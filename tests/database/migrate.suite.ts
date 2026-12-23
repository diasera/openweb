import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, onTestFinished } from "vitest";
import { isAccountVerifier } from "@/lib/db/connection.mts";
import { readStructure, structureProblems } from "../../scripts/database/catalog.mjs";
import { readDatabaseFiles } from "../../scripts/database/files.mjs";
import { migrate } from "../../scripts/database/migrate.mjs";
import {
  createProject,
  type DatabaseFiles,
  type Engine,
  OWNER_PASSWORD,
  type Project,
  readContents,
  runAs,
  sampleData,
  type Session,
} from "./engines";

const TABLE_COUNT = 19;

const sqlFile = (name: string, sql: string) => ({
  name,
  sql,
  checksum: createHash("sha256").update(sql).digest("hex"),
});
const names = (list: { name: string }[]) => list.map((file) => file.name);

async function isManaged(session: Session): Promise<boolean> {
  const [row] = await session.query("select to_regnamespace('openweb') is not null as managed");
  return row.managed;
}

/** Bentuk lengkap skema `public`: bukan hanya kolom, tetapi juga semua aturannya. */
async function describeSchema(session: Session): Promise<Record<string, string[]>> {
  const list = async (sql: string) => (await session.query(sql)).map((row) => row.line as string).sort();
  const ours = "relnamespace = 'public'::regnamespace";
  return {
    columns: await list(`
      select c.relname || '.' || a.attname || ' ' || format_type(a.atttypid, a.atttypmod)
        || case when a.attnotnull then ' not null' else '' end
        || coalesce(' default ' || pg_get_expr(d.adbin, d.adrelid), '') as line
      from pg_class c
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
      where c.${ours} and c.relkind = 'r'`),
    constraints: await list(`
      select conrelid::regclass || ' ' || conname || ' ' || pg_get_constraintdef(oid) as line
      from pg_constraint where connamespace = 'public'::regnamespace and contype in ('c', 'f', 'p', 'u')`),
    indexes: await list("select indexdef as line from pg_indexes where schemaname = 'public'"),
    triggers: await list(`
      select pg_get_triggerdef(t.oid) as line from pg_trigger t
      join pg_class c on c.oid = t.tgrelid where c.${ours} and not t.tgisinternal`),
    enums: await list(`
      select t.typname || ' ' || string_agg(e.enumlabel, ',' order by e.enumsortorder) as line
      from pg_enum e join pg_type t on t.oid = e.enumtypid group by t.typname`),
    search: await list(`
      select c.cfgname || ' ' || m.maptokentype || ' ' || m.mapseqno || ' ' || m.mapdict::regdictionary as line
      from pg_ts_config c join pg_ts_config_map m on m.mapcfg = c.oid
      where c.cfgnamespace = 'public'::regnamespace`),
    access: await list(`
      select tablename || ' ' || policyname || ' ' || cmd || ' ' || roles::text || ' ' || coalesce(qual, '-')
        || ' ' || coalesce(with_check, '-') as line
      from pg_policies where schemaname = 'public' and roles && array['web_reader', 'web_writer']::name[]`),
    grants: await list(`
      select grantee || ' ' || table_name || '.' || column_name || ' ' || privilege_type as line
      from information_schema.column_privileges
      where table_schema = 'public' and grantee in ('web_reader', 'web_writer')`),
    protected: await list(`select relname || ' ' || relrowsecurity as line from pg_class where ${ours} and relkind = 'r'`),
  };
}

/** Fungsi yang dimiliki skema baru; versi lama boleh masih punya fungsi lain. */
async function describeFunctions(session: Session): Promise<Map<string, string>> {
  const rows = await session.query(`
    select p.oid::regprocedure::text as name,
      concat_ws(' ', l.lanname, p.provolatile, p.prosecdef, p.proparallel, p.proconfig::text, p.prosrc) as body
    from pg_proc p join pg_language l on l.oid = p.prolang
    where p.pronamespace = 'public'::regnamespace`);
  return new Map(rows.map((row) => [row.name, String(row.body).replace(/\s+/g, " ")]));
}

/** Semua yang bisa dilakukan peran Data API, jalur yang dipakai situs versi lama. */
async function describeDataApi(session: Session): Promise<string[]> {
  const roles = "array['anon', 'authenticated', 'service_role']";
  const rows = await session.query(`
    select concat_ws(' ', grantee, privilege_type, table_name, column_name) as line
      from information_schema.column_privileges
      where table_schema = 'public' and grantee = any(${roles})
    union all
    select concat_ws(' ', grantee, privilege_type, table_name)
      from information_schema.table_privileges
      where table_schema = 'public' and grantee = any(${roles})
    union all
    select concat_ws(' ', role, 'EXECUTE', p.oid::regprocedure)
      from pg_proc p cross join unnest(${roles}) as role
      where p.pronamespace = 'public'::regnamespace and has_function_privilege(role, p.oid, 'execute')
    union all
    select concat_ws(' ', tablename, policyname, cmd, roles::text, qual, with_check)
      from pg_policies where schemaname = 'public' and roles && ${roles}::name[]`);
  return rows.map((row) => row.line);
}

const countRows = (session: Session, role: string, table: string) =>
  runAs(session, role, `select count(*)::int as n from public.${table}`);

export function describeMigrations(engine: Engine) {
  describe(`migrasi di ${engine.version}`, () => {
    let files: DatabaseFiles;
    let sample: string;
    let fresh: Project;
    let firstReport: Awaited<ReturnType<typeof migrate>>;

    beforeAll(async () => {
      [files, sample] = await Promise.all([readDatabaseFiles(), sampleData()]);
      fresh = await createProject(engine);
      firstReport = await migrate(fresh.session, { files, ownerPassword: OWNER_PASSWORD });
    });
    afterAll(() => fresh.close());

    /** Salinan yang ditutup begitu ujinya selesai. */
    async function copyOf(project: Project): Promise<Session> {
      const { session, close } = await project.copy();
      onTestFinished(close);
      return session;
    }

    describe("database baru", () => {
      it("disiapkan lengkap tanpa membutuhkan hak superuser", async () => {
        const [owner] = await fresh.session.query("select current_setting('is_superuser') as superuser");
        expect(owner.superuser).toBe("off");
        expect(firstReport).toMatchObject({
          mode: "fresh",
          migrations: names(files.migrations),
          definitions: names(files.definitions),
          accounts: ["web_reader", "web_writer"],
        });
        const structure = await readStructure(fresh.session);
        expect(structureProblems(files.structure!, structure)).toEqual([]);
        expect(Object.keys(structure.tables)).toHaveLength(TABLE_COUNT);
      });

      it("pembaruan berikutnya tidak mengulang apa pun", async () => {
        const before = await describeSchema(fresh.session);
        const report = await migrate(fresh.session, { files, ownerPassword: OWNER_PASSWORD });
        expect(report).toMatchObject({ mode: "current", migrations: [], definitions: [], accounts: [] });
        expect(await describeSchema(fresh.session)).toEqual(before);
      });

      it("migrasi baru dijalankan sekali; yang gagal tidak meninggalkan sisa", async () => {
        const session = await copyOf(fresh);
        const added = sqlFile("0002_contoh", "create table public.contoh (id integer primary key);");
        const failing = sqlFile("0003_gagal", "create table public.sisa (id integer); select 1 / 0;");

        await expect(
          migrate(session, { files: { ...files, migrations: [...files.migrations, added, failing] } }),
        ).rejects.toThrow(/0003_gagal: division by zero/);
        expect((await readStructure(session)).tables).not.toHaveProperty("contoh");

        const extended = { ...files, migrations: [...files.migrations, added] };
        const report = await migrate(session, { files: extended });
        expect(report).toMatchObject({ mode: "current", migrations: ["0002_contoh"] });
        // Tabel baru membutuhkan hak dan pemicunya, jadi definisi ikut diterapkan.
        expect(report.definitions).toEqual(names(files.definitions));
        expect((await migrate(session, { files: extended })).migrations).toEqual([]);
      });

      it("tabel baru yang lupa dikunci ditolak", async () => {
        const added = sqlFile("0002_contoh", "create table public.contoh (id integer primary key);");
        const structure = {
          enums: files.structure!.enums,
          tables: {
            ...files.structure!.tables,
            contoh: { id: { type: "integer", nullable: false, hasDefault: false } },
          },
        };
        await expect(
          migrate(fresh.session, {
            files: { ...files, structure, migrations: [...files.migrations, added] },
          }),
        ).rejects.toThrow(/tabel contoh belum dikunci/);
      });

      it("riwayat migrasi yang tidak cocok ditolak", async () => {
        const [first] = files.migrations;
        const attempt = (migrations: typeof files.migrations) =>
          migrate(fresh.session, { files: { ...files, migrations } });

        await expect(attempt([sqlFile(first.name, `${first.sql}\n-- diubah`)])).rejects.toThrow(
          /tidak boleh diubah/,
        );
        await expect(attempt([])).rejects.toThrow(/berkasnya tidak ada/);
        await expect(attempt([sqlFile("0000_terlambat", "select 1"), first])).rejects.toThrow(
          /0000_terlambat harus bernomor setelah/,
        );
      });

      it("struktur yang diubah tangan dan tidak cocok dengan kode situs ditolak", async () => {
        const session = await copyOf(fresh);
        await session.exec("alter table public.members drop column nim");
        await expect(migrate(session, { files })).rejects.toThrow(/kolom members\.nim tidak ada/);
      });

      it("sandi akun disimpan dalam bentuk SCRAM, dan hanya diganti bila diminta", async () => {
        const session = await copyOf(fresh);
        // Hanya superuser yang boleh melihat sandi tersimpan.
        const stored = async () =>
          (await runAs(
            session,
            "postgres",
            "select rolname as name, rolpassword as verifier from pg_authid where rolcanlogin and rolname like 'web\\_%' order by 1",
          )) as { name: "web_reader" | "web_writer"; verifier: string }[];
        const follows = async (password: string) =>
          (await stored()).map(({ name, verifier }) => isAccountVerifier(verifier, password, name));
        expect(await follows(OWNER_PASSWORD)).toEqual([true, true]);

        // Situs yang tayang memakai sandi lama akan langsung terputus, jadi tidak boleh diam-diam.
        const before = await stored();
        const ownerPassword = `${OWNER_PASSWORD}-baru`;
        await expect(migrate(session, { files, ownerPassword })).rejects.toThrow(
          /DATABASE_URL[\s\S]*--new-password/,
        );
        expect(await stored()).toEqual(before);

        const replaced = await migrate(session, { files, ownerPassword, replaceAccounts: true });
        expect(replaced.accounts).toEqual(["web_reader", "web_writer"]);
        expect(await follows(ownerPassword)).toEqual([true, true]);
      });

      it("rahasia situs dibuat sekali secara acak, dan hanya terbaca server", async () => {
        const read = async (session: Session) =>
          Object.fromEntries(
            (await session.query("select name, value from openweb.secrets")).map((row) => [row.name, row.value]),
          );
        const session = await copyOf(fresh);
        const secrets = await read(session);
        expect(firstReport.secrets).toEqual(["session", "push"]);
        expect(Buffer.from(secrets.session, "base64url")).toHaveLength(32);
        expect(JSON.parse(secrets.push)).toEqual({
          publicKey: expect.stringMatching(/^[\w-]{87}$/),
          privateKey: expect.stringMatching(/^[\w-]{43}$/),
        });

        expect((await migrate(session, { files })).secrets).toEqual([]);
        expect(await read(session)).toEqual(secrets);

        // Mengganti rahasia sesi tidak menyentuh kunci yang dipasang pemiliknya di panel.
        await session.exec("insert into openweb.secrets (name, value) values ('storage', 'sb_secret_panel')");
        const renewed = await migrate(session, { files, newSecret: true });
        expect(renewed.secrets).toEqual(["session"]);
        const { session: renewedSession, ...kept } = await read(session);
        expect(renewedSession).not.toBe(secrets.session);
        expect(kept).toEqual({ push: secrets.push, storage: "sb_secret_panel" });

        const steal = "select value from openweb.secrets";
        expect(await runAs(session, "web_writer", steal)).toHaveLength(3);
        for (const role of ["web_reader", "anon", "authenticated", "service_role"]) {
          expect([role, await runAs(session, role, steal)]).toEqual([
            role,
            expect.stringMatching(/permission denied/),
          ]);
        }
      });
    });

    describe("hak akses", () => {
      let project: Project;
      let session: Session;
      beforeAll(async () => {
        project = await fresh.copy();
        session = project.session;
        await session.exec(sample);
      });
      afterAll(() => project.close());

      it("halaman publik hanya melihat isi yang sudah terbit", async () => {
        const visible = {
          media: 1,
          media_slides: 1,
          comments: 1,
          content_reactions: 2,
          member_mentions: 2,
          blog_posts: 1,
          events: 1,
          music_tracks: 1,
          members: 2,
          albums: 1,
          messages: 1,
          notifications: 2,
          site_settings: 1,
        };
        for (const [table, n] of Object.entries(visible)) {
          expect([table, await countRows(session, "web_reader", table)]).toEqual([table, [{ n }]]);
        }
      });

      it.each([
        "select 1 from public.admins",
        "select 1 from public.visitors",
        "select 1 from public.message_likes",
        "select 1 from public.push_subscriptions",
        "select 1 from public.banned_ips",
        "select 1 from public.rate_limits",
        "select ip_address from public.media",
        "select ip_address from public.comments",
        "select user_agent from public.messages",
        "select visitor_id from public.content_reactions",
        "select created_by from public.events",
        "select storage_path from public.music_tracks",
        "select * from openweb.applied",
        "insert into public.messages (content) values ('x')",
        "update public.messages set likes = 99",
        "delete from public.media",
        "create table public.titipan (id integer)",
      ])("halaman publik ditolak: %s", async (sql) => {
        expect(await runAs(session, "web_reader", sql)).toMatch(/permission denied/);
      });

      // Kueri ini menyentuh constraint, pemicu, dan fungsi yang dipanggilnya.
      it.each([
        "insert into public.blog_posts (title, slug, content_html) values ('Baru', 'baru', '<p>Satu dua</p>') returning content_text",
        "insert into public.members (slug, name) values ('anggota-tiga', 'Anggota Tiga') returning slug",
        "update public.events set url = 'https://contoh.id/' where url = '/agenda' returning url",
        "insert into public.media (type, url, mime_type) values ('photo', 'https://contoh.id/x.jpg', 'image/jpeg') returning type",
        "delete from public.comments returning id",
        "select password_hash from public.admins",
      ])("server boleh: %s", async (sql) => {
        expect(await runAs(session, "web_writer", sql)).toEqual(expect.arrayContaining([expect.any(Object)]));
      });

      it.each([
        "create table public.titipan (id integer)",
        "alter table public.media disable row level security",
        "drop table public.media",
        "truncate public.media",
        "select * from openweb.state",
      ])("server ditolak: %s", async (sql) => {
        expect(await runAs(session, "web_writer", sql)).toMatch(/permission denied|must be owner/);
      });

      it.each(["anon", "authenticated", "service_role"])("jalur Data API tertutup untuk %s", async (role) => {
        expect(await runAs(session, role, "select 1 from public.media")).toMatch(/permission denied/);
      });
    });

    describe("database versi lama", () => {
      let legacy: Project;
      let before: Record<string, string[]>;
      beforeAll(async () => {
        legacy = await createProject(engine);
        await legacy.session.exec(files.legacySchema);
        await legacy.session.exec(sample);
        before = await readContents(legacy.session);
      });
      afterAll(() => legacy.close());

      it("data ujinya mengisi semua tabel", () => {
        expect(Object.keys(before)).toHaveLength(TABLE_COUNT);
        expect(Object.values(before).every((rows) => rows.length > 0)).toBe(true);
      });

      it("uji coba tidak meninggalkan apa pun", async () => {
        const { session } = legacy;
        const schema = await describeSchema(session);
        const report = await migrate(session, { files, ownerPassword: OWNER_PASSWORD, dryRun: true });
        expect(report.mode).toBe("adopted");
        expect(await isManaged(session)).toBe(false);
        expect(await readContents(session)).toEqual(before);
        expect(await describeSchema(session)).toEqual(schema);
        expect(await session.query("select 1 from pg_roles where rolname like 'web\\_%'")).toEqual([]);
      });

      it("adopsi dibatalkan seluruhnya bila ada satu nilai yang berubah", async () => {
        const { session } = legacy;
        const altering = "update public.members set bio = 'tertimpa' where slug = 'anggota-dua';";
        const broken = { ...files, legacySchema: `${files.legacySchema}\n${altering}` };
        await expect(migrate(session, { files: broken })).rejects.toThrow(/Isi tabel members berubah/);
        expect(await readContents(session)).toEqual(before);
        expect(await isManaged(session)).toBe(false);
      });

      it("versi yang lebih lama lagi ikut dirapikan sebelum diadopsi", async () => {
        const session = await copyOf(legacy);
        // Sebelum fitur musik Pin, tab pilihan, dan label judul ada, plus kolom yang sudah lama mati.
        await session.exec(`
          alter table public.site_settings
            drop column hero_show_title, drop column hero_badge, drop column nav_tab;
          update public.site_settings set site_alternate_name = 'Contoh', hero_title = '.';
          update public.media set reviewed_at = created_at + interval '1 day' where status = 'rejected';
          alter table public.media drop column updated_at cascade;
          alter table public.media
            drop column music_start_seconds cascade, drop column music_track_id cascade;
          alter table public.music_tracks
            drop column pending_media_id cascade, drop column content_hash cascade;
          alter table public.visitors add column location text;
          update public.visitors set location = 'Kota Contoh';
          alter table public.admins drop constraint admins_username_lowercase_check;
          update public.admins set username = 'Pengelola' where username = 'pengelola';
        `);
        const report = await migrate(session, { files });
        // Yang dirapikan jembatan disebutkan satu per satu, tidak diam-diam.
        expect(report).toMatchObject({
          mode: "adopted",
          tidied: [
            "admins.username",
            "site_settings.hero_title",
            "site_settings.updated_at",
            "visitors.location",
          ],
        });
        expect(await describeSchema(session)).toEqual(await describeSchema(fresh.session));
        const after = await readContents(session);
        for (const table of ["admins", "members", "blog_posts", "comments", "visitors"]) {
          expect(after[table]).toEqual(before[table]);
        }
        expect(after.media).toHaveLength(before.media.length);
        // Tampilannya tidak berubah: judul yang dulu disamarkan dengan simbol menjadi sakelar.
        const [settings] = await session.query(
          "select hero_title, hero_show_title, hero_badge, nav_tab from public.site_settings",
        );
        expect(settings).toEqual({
          hero_title: null,
          hero_show_title: false,
          hero_badge: "Contoh",
          nav_tab: "blog",
        });
        // Pin lama tidak semuanya tampak baru berubah hari ini.
        expect(
          await session.query(
            "select 1 from public.media where updated_at <> greatest(created_at, coalesce(reviewed_at, created_at))",
          ),
        ).toEqual([]);
      });

      describe("setelah diadopsi", () => {
        let project: Project;
        let session: Session;
        let report: Awaited<ReturnType<typeof migrate>>;
        beforeAll(async () => {
          project = await legacy.copy();
          session = project.session;
          report = await migrate(session, { files, ownerPassword: OWNER_PASSWORD });
        });
        afterAll(() => project.close());

        it("tidak satu pun isinya berubah", async () => {
          expect(report).toMatchObject({
            mode: "adopted",
            migrations: [],
            definitions: names(files.definitions),
            rows: Object.values(before).flat().length,
            tidied: [],
          });
          expect(await readContents(session)).toEqual(before);
        });

        it("strukturnya sama persis dengan database yang disiapkan dari nol", async () => {
          expect(await describeSchema(session)).toEqual(await describeSchema(fresh.session));
          const functions = await describeFunctions(session);
          for (const [name, body] of await describeFunctions(fresh.session)) {
            expect([name, functions.get(name)]).toEqual([name, body]);
          }
        });

        it("situs versi lama yang masih tayang tetap bisa bekerja", async () => {
          const allowed = new Set(await describeDataApi(session));
          const needed = await describeDataApi(legacy.session);
          expect(needed.length).toBeGreaterThan(500);
          expect(needed.filter((line) => !allowed.has(line))).toEqual([]);
          for (const [role, table] of [["anon", "media"], ["service_role", "admins"]]) {
            const rows = await countRows(session, role, table);
            expect(rows).toEqual(await countRows(legacy.session, role, table));
            expect(rows).toEqual([{ n: expect.any(Number) }]);
          }
        });

        it("pembaruan berikutnya memperlakukannya seperti database biasa", async () => {
          expect(await migrate(session, { files, ownerPassword: OWNER_PASSWORD })).toMatchObject({
            mode: "current",
            migrations: [],
            definitions: [],
          });
        });
      });
    });
  });
}
