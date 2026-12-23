import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

/** Akar repo, supaya skrip berjalan benar dari folder mana pun. */
export const ROOT = fileURLToPath(new URL("../../", import.meta.url));

/** Windows menyimpan akhir baris CRLF; sidiknya harus sama dengan di server. */
const normalize = (sql) => sql.replace(/\r\n/g, "\n");

/** @returns {Promise<{ name: string; sql: string; checksum: string }[]>} */
async function readFolder(folder) {
  const names = (await readdir(`${ROOT}database/${folder}`)).filter((name) => name.endsWith(".sql"));
  return Promise.all(
    names.sort().map(async (name) => {
      const sql = normalize(await readFile(`${ROOT}database/${folder}/${name}`, "utf8"));
      return {
        name: name.replace(/\.sql$/, ""),
        sql,
        checksum: createHash("sha256").update(sql).digest("hex"),
      };
    }),
  );
}

/**
 * Seluruh isi folder `database/`: migrasi berurutan, definisi yang boleh
 * dijalankan ulang, dan jembatan dari skema versi lama.
 */
export async function readDatabaseFiles() {
  const [migrations, definitions, legacySchema, structure] = await Promise.all([
    readFolder("migrations"),
    readFolder("definitions"),
    readFile(`${ROOT}database/legacy-schema.sql`, "utf8").then(normalize),
    readFile(`${ROOT}database/structure.json`, "utf8").then(JSON.parse, () => null),
  ]);
  return { migrations, definitions, legacySchema, structure };
}
