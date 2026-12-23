import { readFile } from "node:fs/promises";
import { PGlite as Newest } from "@electric-sql/pglite";
import { pgcrypto as newestCrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { PGlite as Hosted } from "pglite-17";
import { pgcrypto as hostedCrypto } from "pglite-17/contrib/pgcrypto";
import type { Session } from "../../scripts/database/catalog.mjs";
import { readDatabaseFiles, ROOT } from "../../scripts/database/files.mjs";
import { scratchSession } from "../../scripts/database/scratch.mjs";

export type { Session };
export type DatabaseFiles = Awaited<ReturnType<typeof readDatabaseFiles>>;

/** Versi yang dijanjikan bekerja: yang dipakai Supabase, dan yang terbaru. */
export const ENGINES = [
  {
    version: "PostgreSQL 17",
    open: (loadDataDir?: Blob) => new Hosted({ loadDataDir, extensions: { pgcrypto: hostedCrypto } }),
  },
  {
    version: "PostgreSQL 19",
    open: (loadDataDir?: Blob) => new Newest({ loadDataDir, extensions: { pgcrypto: newestCrypto } }),
  },
];
export type Engine = (typeof ENGINES)[number];

/** Sandi pemilik database uji; sengaja memuat karakter yang sulit di sebuah alamat. */
export const OWNER_PASSWORD = "sandi@pemilik/contoh#1";

/**
 * Pemilik database di Supabase bukan superuser: hanya boleh membuat peran dan
 * melewati aturan baris. Perintah yang butuh lebih dari itu harus gagal di sini
 * juga, bukan baru ketahuan di database sungguhan.
 */
export const OWNER = "pemilik";

/** Peran dan tabel Storage yang sudah ada di setiap proyek Supabase baru. */
const SUPABASE_DEFAULTS = `
  create role ${OWNER} createrole createdb bypassrls;
  alter database postgres owner to ${OWNER};
  -- Satu-satunya pengaturan superuser yang dibuka Supabase dan dipakai di sini.
  grant set on parameter session_replication_role to ${OWNER};
  create role anon nologin;
  create role authenticated nologin;
  create role service_role nologin bypassrls;
  create schema storage;
  create table storage.buckets (
    id text primary key,
    name text not null,
    public boolean default false,
    file_size_limit bigint,
    allowed_mime_types text[]
  );
  grant usage on schema storage to ${OWNER};
  grant all on storage.buckets to ${OWNER};
`;

/** Data fiktif untuk semua tabel, sengaja memuat karakter dan relasi yang sulit. */
export const sampleData = () => readFile(`${ROOT}tests/database/sample-data.sql`, "utf8");

/** Satu proyek Supabase tiruan. Tutup begitu selesai: tiap database memakai banyak memori. */
export interface Project {
  db: ReturnType<Engine["open"]>;
  session: Session;
  /** Salinan terpisah dengan isi yang sama, untuk uji yang mengubah database. */
  copy(): Promise<Project>;
  close(): Promise<void>;
}

/** Proyek yang masih kosong, dibuka sebagai pemiliknya. */
export async function createProject({ open }: Engine): Promise<Project> {
  async function wrap(db: Project["db"]): Promise<Project> {
    const session = scratchSession(db);
    await session.exec(`set role ${OWNER}`);
    return {
      db,
      session,
      copy: async () => wrap(open(await db.dumpDataDir("none"))),
      close: () => db.close(),
    };
  }
  const db = open();
  await db.exec(SUPABASE_DEFAULTS);
  return wrap(db);
}

/** Isi seluruh tabel `public` sebagai teks, tanpa memakai kode yang sedang diuji. */
export async function readContents(session: Session): Promise<Record<string, string[]>> {
  const tables = await session.query(
    "select tablename as name from pg_tables where schemaname = 'public' order by tablename",
  );
  const contents: Record<string, string[]> = {};
  // Tiap mesin punya zona waktu bawaan sendiri; yang dibandingkan nilainya.
  await session.exec("set timezone = 'UTC'");
  for (const { name } of tables) {
    const rows = await session.query(
      `select to_jsonb(t)::text as line from public."${name}" t order by to_jsonb(t)::text`,
    );
    contents[name] = rows.map((row) => row.line);
  }
  await session.exec("reset timezone");
  return contents;
}

/**
 * Jalankan kueri sebagai peran lain lalu batalkan, jadi database ujinya tetap
 * sama. Hasilnya baris, atau pesan penolakannya.
 */
export async function runAs(session: Session, role: string, sql: string): Promise<unknown> {
  await session.exec(`begin; set local role ${role}`);
  try {
    return await session.query(sql);
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  } finally {
    await session.exec("rollback");
  }
}
