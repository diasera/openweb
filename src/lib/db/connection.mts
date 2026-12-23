import { createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { SUPABASE_ROOT_CA } from "./supabase-ca.mts";

/**
 * Alamat dan akun database, dipakai situs dan skrip `scripts/db-*.mjs`.
 * Berakhiran `.mts`, tanpa alias `@/`, dan hanya memakai tipe yang bisa
 * dihapus, supaya Node menjalankannya langsung tanpa proses build.
 */

/** Akun terbatas milik situs; haknya di database/definitions/20_access.sql. */
export type DatabaseAccount = "web_reader" | "web_writer";

export const DATABASE_ACCOUNTS: readonly DatabaseAccount[] = ["web_reader", "web_writer"];

export interface ConnectionOptions {
  host: string;
  port: number;
  database: string;
  user: string;
  password: string;
  ssl: false | { rejectUnauthorized: true; ca?: string };
}

const ADDRESS =
  /^postgres(?:ql)?:\/\/([^:/?#]+):(.*)@(\[[^\]]+\]|[^@:/?#]+)(?::(\d+))?\/([^/?#]+)(?:\?(.*))?$/;
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);
const SUPABASE_POOLER = /\.pooler\.supabase\.com$/;
/** Mode transaksi pooler Supabase; hanya mode ini yang muat untuk banyak fungsi serverless. */
const TRANSACTION_PORT = 6543;

/** `false` bila kosong atau masih alamat contoh dari .env.example. */
export function isDatabaseUrlSet(url: string | undefined): url is string {
  return Boolean(url?.trim()) && !url!.includes("YOUR-PROJECT-REF");
}

/**
 * Alamat database situs ini. `POSTGRES_URL` dipasang sendiri oleh integrasi
 * Supabase di Vercel, jadi yang deploy lewat sana tidak mengisi apa pun.
 */
export function databaseUrl(): string | undefined {
  const { DATABASE_URL, POSTGRES_URL } = process.env;
  return [DATABASE_URL, POSTGRES_URL].find(isDatabaseUrlSet);
}

/** Sandi boleh ditulis apa adanya maupun dalam bentuk persen seperti saran Supabase. */
function decodePart(value: string): string {
  if (!/%[0-9a-f]{2}/i.test(value)) return value;
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/**
 * Urai `DATABASE_URL`. Sandi diambil sampai `@` terakhir, jadi sandi berisi
 * `@`, `/`, atau `#` tetap terbaca. Pesan galatnya tidak pernah memuat sandi.
 */
export function parseDatabaseUrl(url: string): ConnectionOptions {
  const match = ADDRESS.exec(url.trim());
  if (!match) {
    throw new Error(
      "DATABASE_URL tidak dikenali. Salin alamat pooler dari tombol Connect di dasbor Supabase. " +
        "Di file .env, tanda # dan $ pada sandinya ditulis %23 dan %24.",
    );
  }
  const [, user, password, host, port, database, query] = match;
  if (/^\[.*\]$/.test(password)) {
    throw new Error(
      "Sandi di DATABASE_URL masih diapit kurung siku. Ganti seluruh bagian itu, termasuk kurungnya, dengan sandi database.",
    );
  }
  return {
    host: host.replace(/^\[|\]$/g, ""),
    port: port ? Number(port) : 5432,
    database: decodePart(database),
    user: decodePart(user),
    password: decodePart(password),
    ssl: sslFor(host, new URLSearchParams(query ?? "").get("sslmode")),
  };
}

/** Sertifikat server selalu diperiksa; hanya database di komputer sendiri yang tanpa SSL. */
function sslFor(host: string, mode: string | null): ConnectionOptions["ssl"] {
  if (mode === "disable" || LOCAL_HOSTS.has(host)) return false;
  return /\.supabase\.(?:com|co)$/.test(host)
    ? { rejectUnauthorized: true, ca: SUPABASE_ROOT_CA }
    : { rejectUnauthorized: true };
}

/**
 * Alamat proyek Supabase tempat berkasnya disimpan, dibaca dari alamat
 * databasenya. `null` = databasenya bukan milik Supabase.
 */
export function supabaseProjectUrl(url: string): string | null {
  const { host, user } = parseDatabaseUrl(url);
  const project = SUPABASE_POOLER.test(host)
    ? user.split(".")[1]
    : /^db\.([^.]+)\.supabase\.co$/.exec(host)?.[1];
  return project ? `https://${project}.supabase.co` : null;
}

const sign = (key: string | Buffer, text: string) =>
  createHmac("sha256", key).update(text).digest();

/**
 * Sandi akun terbatas diturunkan dari sandi pemilik databasenya, jadi pemilik
 * situs cukup mengisi satu alamat.
 */
export function accountPassword(ownerPassword: string, account: DatabaseAccount): string {
  return sign(ownerPassword, `database-account:${account}`).toString("base64url");
}

/** Koneksi sebagai akun terbatas pada database yang sama. */
export function accountConnection(url: string, account: DatabaseAccount): ConnectionOptions {
  const owner = parseDatabaseUrl(url);
  // Pooler Supabase mengenali proyek dari akhiran nama: `postgres.<proyek>`.
  const dot = owner.user.indexOf(".");
  return {
    ...owner,
    port: SUPABASE_POOLER.test(owner.host) ? TRANSACTION_PORT : owner.port,
    user: dot === -1 ? account : `${account}${owner.user.slice(dot)}`,
    password: accountPassword(owner.password, account),
  };
}

/**
 * Sandi dalam bentuk yang disimpan PostgreSQL (SCRAM-SHA-256, RFC 7677). Yang
 * dikirim ke database hanya bentuk ini, jadi sandi aslinya tidak masuk log.
 */
export function scramVerifier(password: string, salt: Buffer, iterations = 4096): string {
  const salted = pbkdf2Sync(password, salt, iterations, 32, "sha256");
  const storedKey = createHash("sha256").update(sign(salted, "Client Key")).digest("base64");
  const serverKey = sign(salted, "Server Key").toString("base64");
  return `SCRAM-SHA-256$${iterations}:${salt.toString("base64")}$${storedKey}:${serverKey}`;
}

/**
 * Garamnya harus acak. Server mengirimnya ke siapa pun yang mencoba masuk, jadi
 * garam yang diturunkan dari sandi pemilik bisa dipakai menebak sandi itu tanpa
 * menyentuh server lagi.
 */
export const accountVerifier = (ownerPassword: string, account: DatabaseAccount): string =>
  scramVerifier(accountPassword(ownerPassword, account), randomBytes(16));

/** Apakah `verifier` yang tersimpan dibuat dari sandi pemilik ini. */
export function isAccountVerifier(
  verifier: string,
  ownerPassword: string,
  account: DatabaseAccount,
): boolean {
  const [, iterations, salt] = /^SCRAM-SHA-256\$(\d+):([^$]+)\$/.exec(verifier) ?? [];
  if (!iterations || !salt) return false;
  const password = accountPassword(ownerPassword, account);
  return scramVerifier(password, Buffer.from(salt, "base64"), Number(iterations)) === verifier;
}
