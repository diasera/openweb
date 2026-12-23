import "server-only";
import { isEnvConfigured, requiredSecret } from "@/lib/env.mts";
import { readSecrets, saveSecret, type StoredSecrets } from "@/lib/store/secrets";

/**
 * Rahasia situs. Nilai di environment didahulukan; sisanya diambil dari
 * database, tempat `npm run db:migrate` membuatnya sekali secara acak. Jadi
 * pemilik situs tidak perlu membuat atau menyimpan rahasia apa pun.
 */

const FRESH_MS = 5 * 60_000;
/** Kunci unggahan yang belum dipasang ditanyakan lagi sebentar kemudian. */
const RETRY_MS = 5_000;

let held: { secrets: Promise<StoredSecrets>; until: number } | null = null;

function storedSecrets(): Promise<StoredSecrets> {
  if (held && Date.now() < held.until) return held.secrets;
  const entry = { secrets: readSecrets(), until: Date.now() + FRESH_MS };
  held = entry;
  entry.secrets.then(
    ({ storage }) => {
      if (!storage) entry.until = Date.now() + RETRY_MS;
    },
    () => {
      if (held === entry) held = null;
    },
  );
  return entry.secrets;
}

/** Penanda tangan sesi, tiket unggah, identitas pengunjung, dan sidik kuota. */
export async function signingKey(): Promise<Uint8Array> {
  const { AUTH_SECRET } = process.env;
  const secret = isEnvConfigured(AUTH_SECRET)
    ? requiredSecret("AUTH_SECRET", AUTH_SECRET)
    : (await storedSecrets()).session;
  if (!secret) {
    throw new Error("Rahasia sesi belum dibuat. Jalankan `npm run db:migrate -- --apply`.");
  }
  return new TextEncoder().encode(secret);
}

/** Kunci server untuk menyimpan berkas; `null` = belum dipasang pemilik situs. */
export async function storageKey(): Promise<string | null> {
  const { SUPABASE_SECRET_KEY } = process.env;
  if (isEnvConfigured(SUPABASE_SECRET_KEY)) return SUPABASE_SECRET_KEY;
  return (await storedSecrets()).storage ?? null;
}

/** Dari mana kunci unggahannya: environment tidak bisa diganti lewat panel. */
export async function storageKeySource(): Promise<"environment" | "panel" | null> {
  if (isEnvConfigured(process.env.SUPABASE_SECRET_KEY)) return "environment";
  return (await storedSecrets()).storage ? "panel" : null;
}

export async function saveStorageKey(key: string): Promise<void> {
  await saveSecret("storage", key);
  held = null;
}

export interface PushKeys {
  publicKey: string;
  privateKey: string;
}

/** Pasangan kunci Web Push situs ini. */
export async function pushKeys(): Promise<PushKeys | null> {
  const { NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY } = process.env;
  if (isEnvConfigured(NEXT_PUBLIC_VAPID_PUBLIC_KEY) && isEnvConfigured(VAPID_PRIVATE_KEY)) {
    return {
      publicKey: NEXT_PUBLIC_VAPID_PUBLIC_KEY.trim(),
      privateKey: VAPID_PRIVATE_KEY.trim(),
    };
  }
  const { push } = await storedSecrets();
  return push ? (JSON.parse(push) as PushKeys) : null;
}
