import "server-only";
import { Kysely, PostgresDialect } from "kysely";
import { requiredEnv } from "@/lib/env.mts";
import { accountConnection, type DatabaseAccount, databaseUrl } from "./connection.mts";
import { createPool } from "./pool";
import type { DatabaseSchema } from "./schema.gen";

/**
 * Sambungan terbanyak per akun di satu proses; sisanya mengantre. Pooler paket
 * gratis Supabase menerima 200 sambungan dari seluruh proses sekaligus.
 */
const POOL_SIZE: Record<DatabaseAccount, number> = { web_reader: 8, web_writer: 3 };

export type Database = Kysely<DatabaseSchema>;

const clients = new Map<DatabaseAccount, Database>();

function client(account: DatabaseAccount): Database {
  const existing = clients.get(account);
  if (existing) return existing;
  const connection = accountConnection(requiredEnv("DATABASE_URL", databaseUrl()), account);
  const created: Database = new Kysely<DatabaseSchema>({
    dialect: new PostgresDialect({
      pool: async () => createPool(connection, { max: POOL_SIZE[account] }),
    }),
  });
  clients.set(account, created);
  return created;
}

/** Halaman publik: hanya bisa membaca, dan hanya isi yang sudah terbit. */
export const readDb = () => client("web_reader");

/** Aksi pengunjung yang sudah diperiksa server, dan panel kelola setelah cek sesi. */
export const writeDb = () => client("web_writer");

/** `false` = situs berjalan dengan isi demo, tanpa akun maupun kiriman. */
export const hasDatabase = () => databaseUrl() !== undefined;
