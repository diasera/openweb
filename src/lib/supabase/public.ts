import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/types/database";
import {
  getSupabaseAnonKey,
  getSupabaseUrl,
  hasPublicSupabaseEnv,
} from "./env";

let cachedPublic: {
  url: string;
  key: string;
  client: SupabaseClient<Database>;
} | null = null;

/**
 * Client anon TANPA cookie untuk membaca data publik di server (cacheable).
 * RLS tetap berlaku (hanya data publik yang terbaca). Client bersifat stateless
 * sehingga aman dipakai ulang (singleton per pasangan URL + anon key).
 * Mutasi berhak istimewa memakai admin.ts (service role, server-only); sesi admin
 * aplikasi berbasis cookie sendiri, bukan Supabase Auth.
 */
export function createPublicSupabase(): SupabaseClient<Database> {
  const url = getSupabaseUrl();
  const key = getSupabaseAnonKey();
  if (cachedPublic && cachedPublic.url === url && cachedPublic.key === key) {
    return cachedPublic.client;
  }
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedPublic = { url, key, client };
  return client;
}

/** True bila env Supabase sudah diisi. Bila belum -> web pakai data demo. */
export function isSupabaseConfigured(): boolean {
  return hasPublicSupabaseEnv();
}
