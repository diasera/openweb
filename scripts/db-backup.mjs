import { relative } from "node:path";
import { databaseUrl } from "../src/lib/db/connection.mts";
import { isEnvConfigured, requiredEnv } from "../src/lib/env.mts";
import { checkSetup } from "../src/lib/setup.mts";
import { storageHeaders } from "../src/lib/storage/access.mts";
import { storageServiceUrl } from "../src/lib/storage/address.mts";
import { backup, newBackupFolder, openBackup } from "./database/backup.mjs";
import { ROOT } from "./database/files.mjs";
import { downloadMediaFiles, mediaFilesIn } from "./database/media-files.mjs";
import { loadLocalEnv, runCommand, withDatabase } from "./database/session.mjs";

/**
 * Menyimpan salinan database ke folder `cadangan/`. Database hanya dibaca.
 *
 *   npm run db:backup               seluruh tabel
 *   npm run db:backup -- --photos   ditambah foto, video, dan lagunya
 *
 * Cadangan memuat data pribadi (alamat IP, pesan, sandi terenkripsi), jadi
 * foldernya tidak pernah ikut ke Git dan sebaiknya tidak dibagikan.
 */
const megabytes = (bytes) => `${(bytes / 1_048_576).toFixed(1)} MB`;

/** Kunci berkas yang dipasang di panel, atau dari environment. */
async function storageKey(session) {
  const { SUPABASE_SECRET_KEY } = process.env;
  if (isEnvConfigured(SUPABASE_SECRET_KEY)) return SUPABASE_SECRET_KEY;
  const [{ kept }] = await session.query("select to_regclass('openweb.secrets') is not null as kept");
  if (!kept) return null;
  const [row] = await session.query("select value from openweb.secrets where name = 'storage'");
  return row?.value ?? null;
}

await runCommand(async () => {
  loadLocalEnv();
  checkSetup();
  const url = requiredEnv("DATABASE_URL", databaseUrl());
  const folder = newBackupFolder();
  const log = (text) => console.log(`- ${text}`);
  const key = await withDatabase(url, async (session) => {
    await backup(session, folder, { log });
    return storageKey(session);
  });

  // Dibaca ulang dari disk: cadangan yang tidak terbaca ketahuan sekarang.
  const { lines } = await openBackup(folder);
  const rows = [...lines.values()].flat();
  console.log(`\n${lines.size} tabel (${rows.length} baris) tersimpan dan terbaca kembali di ${relative(".", folder)}`);
  if (!process.argv.includes("--photos")) return;

  const files = mediaFilesIn(rows);
  console.log(`\nMengunduh ${files.length} berkas. Boleh dihentikan; nanti dilanjutkan dari yang belum ada.`);
  // Kiriman yang belum disetujui ada di bucket privat, jadi hanya terbuka dengan kunci server.
  if (!key) log("Kiriman yang belum disetujui dilewati, karena kunci unggahan belum dipasang.");
  const report = await downloadMediaFiles(files, `${ROOT}cadangan/berkas`, {
    access: key ? { service: storageServiceUrl(), headers: storageHeaders(key) } : undefined,
    log,
  });
  console.log(`\n${report.downloaded} berkas baru (${megabytes(report.bytes)}), ${report.kept} sudah ada.`);
  if (report.unavailable.length > 0) {
    console.log(`${report.unavailable.length} berkas tidak ada lagi di penyimpanan, atau butuh kunci server.`);
  }
  if (report.failed.length > 0) {
    throw new Error(`${report.failed.length} berkas gagal diunduh. Jalankan lagi untuk melanjutkan.`);
  }
});
