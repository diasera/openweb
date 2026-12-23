import { readFile, writeFile } from "node:fs/promises";
import { readStructure } from "./database/catalog.mjs";
import { ROOT } from "./database/files.mjs";
import { createScratchDatabase } from "./database/scratch.mjs";
import { runCommand } from "./database/session.mjs";
import { renderTypes } from "./database/types.mjs";

/**
 * Membuat tipe dan catatan struktur dari folder `database/`.
 *
 *   npm run db:types      menulis ulang keduanya
 *   npm run check:types   gagal bila keduanya belum mengikuti migrasi terbaru
 */
const checking = process.argv.includes("--check");

await runCommand(async () => {
  const { db, session } = await createScratchDatabase();
  const structure = await readStructure(session);
  await db.close();

  const outputs = {
    "database/structure.json": `${JSON.stringify(structure, null, 2)}\n`,
    "src/lib/db/schema.gen.ts": renderTypes(structure),
  };
  for (const [path, content] of Object.entries(outputs)) {
    const current = await readFile(`${ROOT}${path}`, "utf8").catch(() => "");
    if (current.replace(/\r\n/g, "\n") === content) continue;
    if (checking) throw new Error(`${path} belum mengikuti migrasi. Jalankan npm run db:types.`);
    await writeFile(`${ROOT}${path}`, content);
    console.log(`${path} ditulis ulang.`);
  }
  console.log(`Tipe database selaras: ${Object.keys(structure.tables).length} tabel.`);
});
