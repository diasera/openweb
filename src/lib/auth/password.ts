import "server-only";
import { scrypt, randomBytes, timingSafeEqual, type ScryptOptions } from "node:crypto";

/**
 * Hash & verifikasi password memakai scrypt bawaan Node (tanpa dependency native).
 * Hanya dipanggil di server action (runtime Node), bukan di middleware/Edge.
 *
 * Format modern (OWASP N=32768, r=8, p=1):
 *   "scrypt$N=32768$r=8$p=1$<salt-hex>$<hash-hex>"
 * Format lama (kompatibilitas mundur, default Node N=16384, r=8, p=1):
 *   "scrypt$<salt-hex>$<hash-hex>"
 */
const KEYLEN = 64;
const CURRENT_SCRYPT = {
  N: 32768,
  r: 8,
  p: 1,
  maxmem: 64 * 1024 * 1024,
} as const;
const MAX_ALLOWED_N = 131072;
const MAX_ALLOWED_R = 16;
const MAX_ALLOWED_P = 4;

// Hash dummy publik (bukan kredensial) untuk menyamakan biaya login username
// yang tidak ada dengan akun yang valid, sehingga timing tidak mengungkap akun.
export const DUMMY_PASSWORD_HASH =
  "scrypt$N=32768$r=8$p=1$9dcd261f7b82fe86a09e1cc597a7192e$562c391327ba3c5a34e6cfd4d54f7e58466489246c2945a63482374eb6016b29c3605ca879656bdb238dfbb299fcdc9f18cdf8f8ec0f103b1b173a058d24e54a";

function deriveScrypt(
  password: string,
  salt: string,
  options?: ScryptOptions,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const callback = (error: Error | null, derivedKey: Buffer) => {
      if (error) reject(error);
      else resolve(derivedKey);
    };
    if (options) scrypt(password, salt, KEYLEN, options, callback);
    else scrypt(password, salt, KEYLEN, callback);
  });
}

function parseParam(segment: string, prefix: string): number | null {
  if (!segment.startsWith(prefix)) return null;
  const value = Number(segment.slice(prefix.length));
  return Number.isInteger(value) && value > 0 ? value : null;
}

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString("hex");
  const derived = await deriveScrypt(password, salt, CURRENT_SCRYPT);
  return `scrypt$N=${CURRENT_SCRYPT.N}$r=${CURRENT_SCRYPT.r}$p=${CURRENT_SCRYPT.p}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts[0] !== "scrypt") return false;

  let salt: string;
  let hashHex: string;
  let options: ScryptOptions | undefined;

  if (parts.length === 3) {
    // Format lama tanpa parameter cost eksplisit (Node default N=16384, r=8, p=1).
    salt = parts[1]!;
    hashHex = parts[2]!;
  } else if (parts.length === 6) {
    const N = parseParam(parts[1]!, "N=");
    const r = parseParam(parts[2]!, "r=");
    const p = parseParam(parts[3]!, "p=");
    if (
      !N ||
      !r ||
      !p ||
      (N & (N - 1)) !== 0 ||
      N > MAX_ALLOWED_N ||
      r > MAX_ALLOWED_R ||
      p > MAX_ALLOWED_P
    ) {
      return false;
    }
    salt = parts[4]!;
    hashHex = parts[5]!;
    options = {
      N,
      r,
      p,
      maxmem: Math.max(CURRENT_SCRYPT.maxmem, 256 * N * r),
    };
  } else {
    return false;
  }

  if (!salt || !/^[0-9a-f]+$/i.test(hashHex) || hashHex.length % 2 !== 0) {
    return false;
  }
  const derived = await deriveScrypt(password, salt, options);
  const expected = Buffer.from(hashHex, "hex");
  if (expected.length !== derived.length) return false;
  return timingSafeEqual(expected, derived);
}
