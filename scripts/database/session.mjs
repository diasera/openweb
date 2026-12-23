import nextEnv from "@next/env";
import pg from "pg";
import {
  accountConnection,
  DATABASE_ACCOUNTS,
  parseDatabaseUrl,
} from "../../src/lib/db/connection.mts";
import { ROOT } from "./files.mjs";

/** @typedef {import("./catalog.mjs").Session} Session */

/** Baca berkas .env persis seperti `npm run dev`, atau seperti `npm run build`. */
export function loadLocalEnv({ development = true } = {}) {
  nextEnv.loadEnvConfig(ROOT, development, { info: () => {}, error: console.error });
}

/**
 * Buka satu sambungan, jalankan `work`, lalu tutup.
 *
 * @template T
 * @param {import("../../src/lib/db/connection.mts").ConnectionOptions} connection
 * @param {(session: Session) => Promise<T>} work
 * @returns {Promise<T>}
 */
async function withConnection(connection, work) {
  const client = new pg.Client({
    ...connection,
    application_name: "openweb-scripts",
    connectionTimeoutMillis: 20_000,
    keepAlive: true,
  });
  // Sambungan yang putus dilaporkan lewat kueri yang sedang berjalan.
  client.on("error", () => {});
  await client.connect();
  try {
    return await work({
      query: async (sql, params) => (await client.query(sql, params)).rows,
      exec: (sql) => client.query(sql),
    });
  } finally {
    await client.end();
  }
}

/**
 * Bekerja sebagai pemilik database.
 *
 * @template T
 * @param {string} url
 * @param {(session: Session) => Promise<T>} work
 * @returns {Promise<T>}
 */
export const withDatabase = (url, work) => withConnection(parseDatabaseUrl(url), work);

/**
 * Pastikan kedua akun situs benar-benar bisa masuk sebelum ada halaman yang
 * bergantung padanya. Pooler kadang butuh beberapa detik mengenali sandi baru.
 *
 * @param {string} url
 * @param {{ attempts?: number; delayMs?: number }} [options]
 */
export async function verifyAccounts(url, { attempts = 5, delayMs = 2_000 } = {}) {
  for (const account of DATABASE_ACCOUNTS) {
    for (let attempt = 1; ; attempt += 1) {
      try {
        await withConnection(accountConnection(url, account), (session) =>
          session.query("select id from public.site_settings"),
        );
        break;
      } catch (error) {
        if (attempt === attempts) {
          throw new Error(`Akun ${account} tidak bisa masuk: ${describe(error)}`, { cause: error });
        }
        await new Promise((resolve) => setTimeout(resolve, delayMs));
      }
    }
  }
}

const describe = (error) => (error instanceof Error ? error.message : String(error));

/** Jalankan perintah CLI: galat ditulis singkat tanpa jejak tumpukan maupun sandi. */
export async function runCommand(work) {
  try {
    await work();
  } catch (error) {
    console.error(`\nGagal: ${describe(error)}`);
    process.exitCode = 1;
  }
}
