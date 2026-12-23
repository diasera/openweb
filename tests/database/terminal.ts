import { execFile } from "node:child_process";
import { ROOT } from "../../scripts/database/files.mjs";

/** Jalankan `scripts/db-migrate.mjs` seperti dari terminal. Variabel kosong = belum diisi. */
export function migrateCommand(
  url: string,
  flags: string[],
  env: Record<string, string> = {},
): Promise<{ code: number; stdout: string; stderr: string }> {
  return new Promise((resolve) => {
    execFile(
      process.execPath,
      [`${ROOT}scripts/db-migrate.mjs`, ...flags],
      {
        env: {
          ...process.env,
          VERCEL_ENV: "",
          DATABASE_URL: url,
          POSTGRES_URL: "",
          // Database ujinya di komputer ini, jadi alamat proyeknya disebutkan sendiri.
          NEXT_PUBLIC_SUPABASE_URL: "https://proyek.supabase.co",
          SUPABASE_SECRET_KEY: "",
          AUTH_SECRET: "",
          ...env,
        },
      },
      (error, stdout, stderr) => resolve({ code: Number(error?.code ?? 0), stdout, stderr }),
    );
  });
}
