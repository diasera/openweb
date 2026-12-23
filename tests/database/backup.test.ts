import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { afterAll, beforeAll, beforeEach, describe, expect, it, onTestFinished } from "vitest";
import { backup, openBackup, restore } from "../../scripts/database/backup.mjs";
import { readDatabaseFiles } from "../../scripts/database/files.mjs";
import { mediaFilesIn } from "../../scripts/database/media-files.mjs";
import { migrate } from "../../scripts/database/migrate.mjs";
import {
  createProject,
  type DatabaseFiles,
  ENGINES,
  type Project,
  readContents,
  sampleData,
  type Session,
} from "./engines";

const [HOSTED, NEWEST] = ENGINES;

/** Ubah isi satu berkas cadangan. */
async function rewrite(path: string, change: (text: string) => string) {
  const text = gunzipSync(await readFile(path)).toString("utf8");
  await writeFile(path, gzipSync(change(text)));
}

describe("cadangan", () => {
  let files: DatabaseFiles;
  let siteTables: string[];
  let source: Project;
  let target: Project;
  let contents: Record<string, string[]>;
  let folder: string;

  beforeAll(async () => {
    files = await readDatabaseFiles();
    siteTables = Object.keys(files.structure!.tables);
    // Dicadangkan dari versi yang dipakai Supabase, dipulihkan ke versi terbaru.
    [source, target] = [await createProject(HOSTED), await createProject(NEWEST)];
    await source.session.exec(files.legacySchema);
    await source.session.exec(await sampleData());
    contents = await readContents(source.session);
    await migrate(target.session, { files });
  });
  afterAll(() => Promise.all([source.close(), target.close()]));

  beforeEach(async () => {
    const parent = await mkdtemp(join(tmpdir(), "openweb-cadangan-"));
    folder = join(parent, "satu");
    onTestFinished(() => rm(parent, { recursive: true }));
  });

  async function emptyTarget(): Promise<Session> {
    const { session, close } = await target.copy();
    onTestFinished(close);
    return session;
  }

  it("kembali utuh di database baru, sampai mikrodetik dan karakter khususnya", async () => {
    const manifest = await backup(source.session, folder);
    expect(manifest.server).toMatch(/^PostgreSQL 17/);
    expect(await readContents(source.session)).toEqual(contents);

    const session = await emptyTarget();
    const report = await restore(session, folder, { siteTables });
    expect(await readContents(session)).toEqual(contents);
    expect(report).toEqual({
      createdAt: manifest.createdAt,
      rows: Object.values(contents).flat().length,
      skipped: [],
    });
  });

  it("dari database lama yang masih punya kolom mati tetap bisa dipulihkan", async () => {
    const { session: older, close } = await source.copy();
    onTestFinished(close);
    await older.exec(`
      alter table public.visitors add column location text;
      update public.visitors set location = 'Kota Contoh';
      create table public.catatan_pemilik (id integer primary key);
      insert into public.catatan_pemilik values (1);
    `);
    await backup(older, folder);

    const session = await emptyTarget();
    const report = await restore(session, folder, { siteTables });
    expect(report.skipped).toEqual(["catatan_pemilik", "visitors.location"]);
    expect(await readContents(session)).toEqual(contents);
  });

  it("uji coba memeriksa semuanya tanpa menyimpan apa pun", async () => {
    await backup(source.session, folder);
    const session = await emptyTarget();
    const before = await readContents(session);
    const report = await restore(session, folder, { siteTables, dryRun: true });
    expect(report.rows).toBeGreaterThan(0);
    expect(await readContents(session)).toEqual(before);
  });

  it("database yang sudah berisi hanya ditimpa bila diminta", async () => {
    await backup(source.session, folder);
    const session = await emptyTarget();
    await session.exec("insert into public.messages (content) values ('Pesan yang lebih baru')");
    const before = await readContents(session);

    await expect(restore(session, folder, { siteTables })).rejects.toThrow(/messages sudah berisi/);
    expect(await readContents(session)).toEqual(before);

    await restore(session, folder, { siteTables, replace: true });
    expect(await readContents(session)).toEqual(contents);
  });

  it("database yang belum disiapkan ditolak dengan petunjuk", async () => {
    await backup(source.session, folder);
    await expect(restore(source.session, folder, { siteTables })).rejects.toThrow(/npm run db:migrate/);
  });

  it.each([
    ["isinya berubah", () => rewrite(`${folder}/members.ndjson.gz`, (text) => text.replace("Anggota Dua", "Orang Lain"))],
    ["barisnya berkurang", () => rewrite(`${folder}/visitors.ndjson.gz`, (text) => text.split("\n")[0])],
    ["berkasnya terpotong", async () => {
      const path = `${folder}/media.ndjson.gz`;
      await writeFile(path, (await readFile(path)).subarray(0, 60));
    }],
    ["satu berkasnya hilang", () => rm(`${folder}/albums.ndjson.gz`)],
    ["belum selesai dibuat", () => rm(`${folder}/manifest.json`)],
  ])("cadangan yang %s ditolak sebelum database disentuh", async (_, damage) => {
    await backup(source.session, folder);
    await damage();
    const session = await emptyTarget();
    const before = await readContents(session);
    await expect(restore(session, folder, { siteTables, replace: true })).rejects.toThrow(
      /rusak|tidak lengkap/,
    );
    expect(await readContents(session)).toEqual(before);
  });

  it("pemulihan dibatalkan bila isinya berubah saat ditulis", async () => {
    await backup(source.session, folder);
    const session = await emptyTarget();
    // Pemicu buatan sendiri yang tetap menyala walau pemicu lain dimatikan.
    await session.exec(`
      create function public.ubah_nama() returns trigger language plpgsql
        as $$ begin new.name := upper(new.name); return new; end $$;
      create trigger ubah_nama before insert on public.members
        for each row execute function public.ubah_nama();
      alter table public.members enable always trigger ubah_nama;
    `);
    const before = await readContents(session);
    await expect(restore(session, folder, { siteTables })).rejects.toThrow(/Isi tabel members tidak sama/);
    expect(await readContents(session)).toEqual(before);
  });

  it("tidak menimpa cadangan yang sudah ada", async () => {
    await backup(source.session, folder);
    await expect(backup(source.session, folder)).rejects.toThrow(/tidak kosong/);
  });

  it("memuat alamat semua foto, video, dan lagu", async () => {
    await backup(source.session, folder);
    const { lines } = await openBackup(folder);
    const paths = mediaFilesIn([...lines.values()].flat()).map((file) => file.path);
    expect(paths.sort()).toEqual([
      "blog/isi.png",
      "blog/sampul.jpg",
      "media-inbox/public/b-1.jpg",
      "media-inbox/public/b.mp4",
      "media-inbox/public/c.png",
      "media/public/a-1.jpg",
      "media/public/a.jpg",
      "members/satu.webp",
      "music-inbox/tracks/b.mp3",
      "music/tracks/a.mp3",
      "site/hero.jpg",
    ]);
  });
});
