import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { requiredEnv } from "@/lib/env";
import type { Database } from "@/lib/types/database";
import { getSupabaseUrl } from "./env";

let cachedAdmin: {
  url: string;
  key: string;
  client: SupabaseClient<Database>;
} | null = null;

/**
 * Supabase client dengan SERVICE ROLE KEY. MELEWATI RLS — akses penuh.
 * WAJIB hanya dipakai di server (route handler / server action) SETELAH
 * sesi owner/admin diverifikasi, atau untuk aksi publik tervalidasi
 * (upload pending, kirim pesan, tracking pengunjung).
 *
 * Client stateless (persistSession: false) sehingga aman dipakai ulang per
 * pasangan URL + service role key. "server-only" memastikan modul ini gagal
 * build bila tak sengaja diimpor client.
 */
export function createAdminSupabase(): SupabaseClient<Database> {
  const url = getSupabaseUrl();
  const key = requiredEnv(
    "SUPABASE_SERVICE_ROLE_KEY",
    process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
  if (cachedAdmin && cachedAdmin.url === url && cachedAdmin.key === key) {
    return cachedAdmin.client;
  }
  const client = createClient<Database>(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  cachedAdmin = { url, key, client };
  return client;
}
