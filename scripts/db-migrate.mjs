import { databaseUrl, parseDatabaseUrl } from "../src/lib/db/connection.mts";
import { requiredEnv } from "../src/lib/env.mts";
import { checkSetup } from "../src/lib/setup.mts";
import { readDatabaseFiles } from "./database/files.mjs";
import { migrate, PASSWORD_CHANGED, readReadiness } from "./database/migrate.mjs";
import { loadLocalEnv, runCommand, verifyAccounts, withDatabase } from "./database/session.mjs";

/**
 * Menyamakan database dengan folder `database/`.
 *
 *   npm run db:migrate              uji coba: semuanya dijalankan lalu dibatalkan
 *   npm run db:migrate -- --apply   menyimpan perubahannya
 *   --new-password                  sandi databasenya baru diganti; akun situs ikut diganti
 *   --new-secret                    mengganti rahasia sesi, jadi semua orang keluar
 *   --check                         dipakai `npm run dev`: hanya memeriksa kesiapannya
 *   --deploy                        dipakai `npm run build`: build situs yang tayang di
 *                                   Vercel menyimpan perubahannya, yang lain memeriksa
 *
 * Database yang masih kosong langsung disiapkan, apa pun perintahnya.
 */
const flags = new Set(process.argv.slice(2));
const building = flags.has("--deploy");
const deploying = building && process.env.VERCEL_ENV === "production";
const checking = flags.has("--check") || (building && !deploying);

const MODES = {
  fresh: "Database baru disiapkan dari nol.",
  adopted: "Database versi lama diadopsi.",
  current: "Database sudah dikenal.",
};

const errorText = (error) => (error instanceof Error ? error.message : String(error));

async function check(url) {
  const files = await readDatabaseFiles();
  let readiness;
  try {
    readiness = await withDatabase(url, (session) =>
      readReadiness(session, { files, ownerPassword: parseDatabaseUrl(url).password }),
    );
  } catch (error) {
    // Tanpa internet, server lokal tetap berguna untuk halaman yang tidak membaca data.
    if (building || error.code?.startsWith("28")) throw error;
    console.log(`Database tidak bisa dihubungi: ${errorText(error)}`);
    return;
  }

  const { empty, prepared, signedIn, pending } = readiness;
  if (empty && !prepared) {
    console.log("Database masih kosong, jadi disiapkan sekarang.");
    return apply(url, { dryRun: false });
  }
  if (!prepared) {
    throw new Error(
      "Database ini belum pernah disiapkan untuk situs.\n" +
        "Cadangkan dulu dengan `npm run db:backup`, coba dengan `npm run db:migrate`, " +
        "lalu simpan dengan `npm run db:migrate -- --apply`.",
    );
  }
  if (!signedIn) throw new Error(PASSWORD_CHANGED);
  if (pending.length === 0) {
    console.log("Database siap dipakai.");
    return;
  }
  const notice =
    `Pembaruan database belum diterapkan: ${pending.join(", ")}. ` +
    "Terapkan dengan `npm run db:migrate -- --apply`.";
  if (building) throw new Error(notice);
  console.log(notice);
}

async function apply(url, { dryRun }) {
  const files = await readDatabaseFiles();
  const started = performance.now();
  const report = await withDatabase(url, (session) =>
    migrate(session, {
      files,
      ownerPassword: parseDatabaseUrl(url).password,
      // Situs yang tayang selalu mengikuti alamat yang dipasang di sana.
      replaceAccounts: deploying || flags.has("--new-password"),
      newSecret: flags.has("--new-secret"),
      dryRun,
      log: (text) => console.log(`- ${text}`),
    }),
  );

  console.log(`\n${MODES[report.mode]}`);
  if (report.mode === "adopted") {
    console.log(
      report.tidied.length > 0
        ? `${report.rows} baris diperiksa. Hanya ini yang dirapikan: ${report.tidied.join(", ")}`
        : `${report.rows} baris diperiksa. Tidak satu nilai pun berubah.`,
    );
  }
  console.log(`Migrasi: ${report.migrations.join(", ") || "tidak ada yang baru"}`);
  console.log(`Definisi: ${report.definitions.join(", ") || "tidak ada yang berubah"}`);
  if (dryRun) {
    console.log("Uji coba berhasil. TIDAK ADA yang disimpan; tambahkan -- --apply untuk menyimpannya.");
    return;
  }
  if (report.secrets.length > 0) console.log("Rahasia situs dibuat acak dan disimpan di database.");
  // Gagal di sini menggagalkan build, jadi situs lama tetap tayang.
  await verifyAccounts(url);
  console.log(`Kedua akun situs bisa masuk. Selesai dalam ${Math.round(performance.now() - started)} ms.`);
}

await runCommand(async () => {
  loadLocalEnv({ development: !building });
  if ((building || checking) && checkSetup() === "demo") {
    console.log("Tanpa database: situs memakai isi contoh.");
    return;
  }
  const url = requiredEnv("DATABASE_URL", databaseUrl());
  if (checking) await check(url);
  else await apply(url, { dryRun: !deploying && !flags.has("--apply") });
});
