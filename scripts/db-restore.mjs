import { relative } from "node:path";
import { databaseUrl } from "../src/lib/db/connection.mts";
import { requiredEnv } from "../src/lib/env.mts";
import { backup, newBackupFolder, restore } from "./database/backup.mjs";
import { readDatabaseFiles } from "./database/files.mjs";
import { loadLocalEnv, runCommand, withDatabase } from "./database/session.mjs";

/**
 * Mengembalikan cadangan buatan `npm run db:backup`.
 *
 *   npm run db:restore -- cadangan/<tanggal>                      uji coba, lalu dibatalkan
 *   npm run db:restore -- cadangan/<tanggal> --apply              menyimpan hasilnya
 *   npm run db:restore -- cadangan/<tanggal> --apply --replace    menimpa isi yang ada
 */
const [folder, ...rest] = process.argv.slice(2);
const flags = new Set(rest);

await runCommand(async () => {
  if (!folder || folder.startsWith("--")) {
    throw new Error("Sebutkan folder cadangannya, misalnya npm run db:restore -- cadangan/2026-01-31_080000");
  }
  loadLocalEnv();
  const url = requiredEnv("DATABASE_URL", databaseUrl());
  const { structure } = await readDatabaseFiles();
  const dryRun = !flags.has("--apply");
  const replace = flags.has("--replace");
  const log = (text) => console.log(`- ${text}`);

  const report = await withDatabase(url, async (session) => {
    if (replace && !dryRun) {
      // Isi yang akan ditimpa disimpan dulu, jadi salah folder pun bisa dibatalkan.
      const current = newBackupFolder();
      await backup(session, current);
      console.log(`Isi sekarang disimpan di ${relative(".", current)}`);
    }
    return restore(session, folder, {
      siteTables: Object.keys(structure.tables),
      replace,
      dryRun,
      log,
    });
  });
  if (report.skipped.length > 0) {
    console.log(`\nDilewati karena tidak ada di struktur sekarang: ${report.skipped.join(", ")}`);
  }
  console.log(
    dryRun
      ? `\nCadangan ${report.createdAt} utuh (${report.rows} baris). TIDAK ADA yang disimpan; tambahkan --apply untuk menyimpannya.`
      : `\nCadangan ${report.createdAt} selesai dipulihkan (${report.rows} baris).`,
  );
});
