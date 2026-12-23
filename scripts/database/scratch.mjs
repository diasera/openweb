import { PGlite } from "@electric-sql/pglite";
import { readDatabaseFiles } from "./files.mjs";
import { migrate } from "./migrate.mjs";

/**
 * PostgreSQL sungguhan yang hidup di memori proses ini saja, untuk membuat
 * tipe dan menguji. Tidak pernah menyentuh database situs.
 *
 * @param {{ query: Function; exec: Function }} db instans PGlite
 * @returns {import("./catalog.mjs").Session}
 */
export function scratchSession(db) {
  return {
    query: async (sql, params) => (await db.query(sql, params)).rows,
    exec: (sql) => db.exec(sql),
  };
}

/** Database baru dengan seluruh migrasi dan definisi terbaru. */
export async function createScratchDatabase() {
  const db = new PGlite();
  const session = scratchSession(db);
  // Struktur yang tercatat bisa jadi belum mengikuti migrasi yang sedang ditulis.
  const files = { ...(await readDatabaseFiles()), structure: null };
  await migrate(session, { files });
  return { db, session };
}
