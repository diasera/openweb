import { sql } from "kysely";
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { hasDatabase, readDb, writeDb } from "@/lib/db";
import { accountConnection } from "@/lib/db/connection.mts";
import { createPool } from "@/lib/db/pool";
import { readDatabaseFiles } from "../../scripts/database/files.mjs";
import { migrate } from "../../scripts/database/migrate.mjs";
import { verifyAccounts, withDatabase } from "../../scripts/database/session.mjs";
import { createProject, type DatabaseFiles, ENGINES, OWNER_PASSWORD, type Project, readContents, sampleData } from "./engines";
import { type Pooler, startPooler } from "./pooler";
import { migrateCommand } from "./terminal";

describe("sambungan lewat Transaction pooler", () => {
  let files: DatabaseFiles;
  let sample: string;
  let project: Project;
  let pooler: Pooler;

  beforeAll(async () => {
    [files, sample] = await Promise.all([readDatabaseFiles(), sampleData()]);
    project = await createProject(ENGINES[0]);
    pooler = await startPooler(project);
    vi.stubEnv("DATABASE_URL", pooler.url);
  });
  afterAll(async () => {
    await Promise.all([readDb().destroy(), writeDb().destroy()]);
    await pooler.close();
    await project.close();
    vi.unstubAllEnvs();
  });

  it("database versi lama diadopsi lewat jaringan, dan kedua akun langsung bisa masuk", async () => {
    await withDatabase(pooler.url, async (session) => {
      await session.exec(files.legacySchema);
      await session.exec(sample);
      const before = await readContents(session);
      const report = await migrate(session, { files, ownerPassword: OWNER_PASSWORD });
      expect(report).toMatchObject({ mode: "adopted", tidied: [], accounts: ["web_reader", "web_writer"] });
      expect(await readContents(session)).toEqual(before);
    });
    await expect(verifyAccounts(pooler.url, { attempts: 1 })).resolves.toBeUndefined();
  });

  it("sandi yang salah ditolak dengan pesan yang menyebut akunnya", async () => {
    const other = pooler.url.replace(OWNER_PASSWORD, "sandi-lain");
    await expect(verifyAccounts(other, { attempts: 1 })).rejects.toThrow(
      /Akun web_reader tidak bisa masuk: password authentication failed/,
    );
  });

  it("situs membaca nilai dalam bentuk yang dipakai kodenya", async () => {
    expect(hasDatabase()).toBe(true);
    const pin = await readDb()
      .selectFrom("media")
      .select(["title", "caption", "is_pinned", "width", "created_at"])
      .executeTakeFirstOrThrow();
    // Waktu tetap teks sampai mikrodetik; angka dan boolean bukan teks.
    expect(pin).toEqual({
      title: 'Pagi di "tenda"',
      caption: "Baris satu\nbaris dua 🏕️",
      is_pinned: true,
      width: 4000,
      created_at: "2025-06-01T02:03:04.123456+00:00",
    });
    const settings = await readDb()
      .selectFrom("site_settings")
      .select(["misi", "theme", "social"])
      .executeTakeFirstOrThrow();
    expect(settings.misi).toEqual(["Satu", "Dua, dengan koma", 'Tiga "berkutip"', "Empat\nberbaris"]);
    expect(settings.theme).toEqual({ primary: "0 122 255", accent: "255 45 85" });
    const { total } = await readDb()
      .selectFrom("members")
      .select((expression) => expression.fn.countAll<number>().as("total"))
      .executeTakeFirstOrThrow();
    expect(total).toBe(2);
  });

  it("akun halaman publik hanya bisa membaca, juga lewat situsnya", async () => {
    await expect(readDb().deleteFrom("media").execute()).rejects.toMatchObject({ code: "25006" });
    await expect(readDb().selectFrom("admins").selectAll().execute()).rejects.toMatchObject({ code: "42501" });
    const mode = await sql<{ zone: string }>`select current_setting('timezone') as zone`.execute(readDb());
    expect(mode.rows).toEqual([{ zone: "UTC" }]);
  });

  it("satu pekerjaan tersimpan seluruhnya atau tidak sama sekali", async () => {
    const save = (slideUrl: string) =>
      writeDb()
        .transaction()
        .execute(async (transaction) => {
          const pin = await transaction
            .insertInto("media")
            .values({ type: "photo", url: "https://contoh.id/baru.jpg", title: "Pin baru" })
            .returning("id")
            .executeTakeFirstOrThrow();
          await transaction
            .insertInto("media_slides")
            .values({ media_id: pin.id, position: 1, type: "photo", url: slideUrl })
            .execute();
        });
    const pins = () => writeDb().selectFrom("media").select("title").where("title", "=", "Pin baru").execute();

    // Slide kedua memakai berkas yang sudah dipakai Pin lain: Pin barunya ikut batal.
    await expect(save("https://proyek.supabase.co/storage/v1/object/public/media/public/a.jpg")).rejects.toMatchObject({
      code: "23505",
    });
    expect(await pins()).toEqual([]);
    await save("https://contoh.id/baru-1.jpg");
    expect(await pins()).toEqual([{ title: "Pin baru" }]);
  });

  it("banyak halaman bersamaan bergantian memakai sedikit sambungan", async () => {
    const answers = await Promise.all(
      Array.from({ length: 24 }, (_, index) =>
        sql<{ answer: number }>`select ${index}::int as answer`.execute(readDb()).then((result) => result.rows[0].answer),
      ),
    );
    expect(answers).toEqual(Array.from({ length: 24 }, (_, index) => index));
    // Paling banyak 8 untuk pembaca dan 3 untuk penulis.
    expect(pooler.open()).toBeLessThanOrEqual(11);
  });

  describe("kumpulan sambungan", () => {
    const createReader = (options: { idleMs?: number; queryTimeoutMs?: number; password?: string } = {}) => {
      const account = accountConnection(pooler.url, "web_reader");
      const { password = account.password, ...limits } = options;
      const pool = createPool({ ...account, password }, { max: 2, ...limits });
      onTestFinished(() => pool.end());
      const ask = async () => {
        const client = await pool.connect();
        try {
          return (await client.query<{ satu: number }>("select 1 as satu", [])).rows;
        } finally {
          client.release();
        }
      };
      return { pool, ask };
    };
    const answer = [{ satu: 1 }];
    let warn: ReturnType<typeof vi.spyOn>;
    beforeEach(() => {
      warn = vi.spyOn(console, "warn").mockImplementation(() => {});
      onTestFinished(() => void vi.restoreAllMocks());
    });

    it("sambungan menganggur yang diputus server diganti tanpa mengganggu halaman", async () => {
      const { ask } = createReader();
      expect(await ask()).toEqual(answer);
      pooler.dropAll();
      await vi.waitFor(() => expect(warn).toHaveBeenCalled());
      expect(await ask()).toEqual(answer);
    });

    it("gagal menyambung dicoba lagi, lalu menyerah dengan galat aslinya", async () => {
      const { ask } = createReader();
      pooler.refuseNext(2);
      expect(await ask()).toEqual(answer);

      const other = createReader();
      pooler.refuseNext(3);
      await expect(other.ask()).rejects.toThrow(/terminated|ECONNRESET/);
    });

    it("sandi yang ditolak tidak dicoba terus, supaya pooler tidak memblokir semuanya", async () => {
      const { ask } = createReader({ password: "sandi-lain" });
      const before = pooler.accepted();
      const refused = () => expect(ask()).rejects.toThrow(/Akun situs ditolak[\s\S]*db:migrate/);
      await refused();
      await Promise.all([refused(), refused(), refused()]);
      expect(pooler.accepted()).toBe(before + 1);

      // Dua menit kemudian cukup satu yang mencoba lagi untuk semuanya.
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 121_000 });
      onTestFinished(() => void vi.useRealTimers());
      await Promise.all([refused(), refused(), refused()]);
      expect(pooler.accepted()).toBe(before + 2);
    });

    it("sambungan yang macet dibuang, bukan dikembalikan ke antrean", async () => {
      const { ask } = createReader({ queryTimeoutMs: 100 });
      await ask();
      const before = pooler.accepted();
      pooler.setSilent(true);
      await expect(ask()).rejects.toThrow(/timeout/);
      pooler.setSilent(false);
      expect(await ask()).toEqual(answer);
      expect(pooler.accepted()).toBe(before + 1);
    });

    it("galat dari kuerinya sendiri tidak membuang sambungan yang sehat", async () => {
      const { pool, ask } = createReader();
      await ask();
      const before = pooler.accepted();
      const client = await pool.connect();
      await expect(client.query("select 1 / 0", [])).rejects.toMatchObject({ code: "22012" });
      client.release();
      expect(await ask()).toEqual(answer);
      expect(pooler.accepted()).toBe(before);
    });

    it("sambungan yang tertidur bersama fungsinya tidak dipakai lagi", async () => {
      const { ask } = createReader();
      await ask();
      const before = pooler.accepted();
      await ask();
      expect(pooler.accepted()).toBe(before);

      // Fungsi dibekukan satu menit: jam berjalan, pengatur waktunya tidak.
      vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 60_000 });
      onTestFinished(() => void vi.useRealTimers());
      expect(await ask()).toEqual(answer);
      expect(pooler.accepted()).toBe(before + 1);
    });

    it("fungsi ditahan sampai sambungan terakhirnya ditutup", async () => {
      const waiting: Promise<unknown>[] = [];
      const key = Symbol.for("@next/request-context");
      Object.assign(globalThis, { [key]: { get: () => ({ waitUntil: (work: Promise<unknown>) => waiting.push(work) }) } });
      onTestFinished(() => void Reflect.deleteProperty(globalThis, key));

      const before = pooler.open();
      const { ask } = createReader({ idleMs: 200 });
      await Promise.all([ask(), ask(), ask()]);
      expect(waiting.length).toBeGreaterThan(0);
      expect(pooler.open()).toBeGreaterThan(before);
      await Promise.all(waiting);
      await vi.waitFor(() => expect(pooler.open()).toBeLessThanOrEqual(before));
    });
  });

  it("perintah db:migrate bekerja dari terminal", async () => {
    const command = (...flags: string[]) => migrateCommand(pooler.url, flags);

    const trial = await command();
    expect(trial.stdout).toMatch(/Database sudah dikenal[\s\S]*TIDAK ADA yang disimpan/);
    const applied = await command("--apply");
    expect(applied.stdout).toMatch(/tidak ada yang baru[\s\S]*Kedua akun situs bisa masuk/);
    expect(trial.stderr + applied.stderr).toBe("");
  });
});
