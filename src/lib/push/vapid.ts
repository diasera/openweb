import "server-only";
import { getSettings, hasDatabase } from "@/lib/data";
import { type PushKeys, pushKeys } from "@/lib/secrets";
import { getSiteOrigin } from "@/lib/site-config";

export interface VapidConfig extends PushKeys {
  /** Kontak yang diwajibkan layanan push; alamat situs bila tidak diatur. */
  subject: string;
}

/** Kunci Web Push beserta kontaknya; `null` = situs berjalan tanpa database. */
export async function getVapidConfig(): Promise<VapidConfig | null> {
  if (!hasDatabase()) return null;
  const keys = await pushKeys();
  if (!keys) return null;
  const origin = getSiteOrigin(await getSettings());
  const subject =
    process.env.VAPID_SUBJECT?.trim() ||
    (origin.startsWith("https://") ? origin : "mailto:admin@example.com");
  return { ...keys, subject };
}

/** Kunci yang boleh dilihat peramban untuk mendaftarkan perangkatnya. */
export async function pushPublicKey(): Promise<string | null> {
  if (!hasDatabase()) return null;
  return (await pushKeys())?.publicKey ?? null;
}
