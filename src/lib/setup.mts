import { databaseUrl, supabaseProjectUrl } from "./db/connection.mts";
import { isEnvConfigured, requiredSecret } from "./env.mts";
import { storageHeaders } from "./storage/access.mts";
import { storageServiceUrl } from "./storage/address.mts";

/**
 * Yang wajib hanya DATABASE_URL; tanpa itu situs memakai isi contoh (mode
 * demo). Alamat penyimpanan berkasnya dibaca dari sana juga. Dipanggil sebelum
 * situs dibangun atau dinyalakan, jadi isian yang salah ketahuan sekarang,
 * bukan saat pengunjung pertama datang.
 */
export function checkSetup(): "database" | "demo" {
  const { NEXT_PUBLIC_SUPABASE_URL, SUPABASE_SECRET_KEY, AUTH_SECRET } = process.env;
  const url = databaseUrl();
  if (!url) {
    // Situs dari versi lama. Kalau dibiarkan, situs yang sudah berisi tayang dengan isi contoh.
    if (isEnvConfigured(NEXT_PUBLIC_SUPABASE_URL)) {
      throw new Error(
        "DATABASE_URL belum diisi. Salin alamat pooler dari tombol Connect di dasbor Supabase; caranya ada di README.md.",
      );
    }
    return "demo";
  }

  const project = supabaseProjectUrl(url);
  if (!isEnvConfigured(NEXT_PUBLIC_SUPABASE_URL)) {
    if (!project) {
      throw new Error(
        "DATABASE_URL ini bukan alamat Supabase. Isi juga NEXT_PUBLIC_SUPABASE_URL dengan alamat proyek tempat berkasnya disimpan.",
      );
    }
    process.env.NEXT_PUBLIC_SUPABASE_URL = project;
  }
  storageServiceUrl();
  if (isEnvConfigured(SUPABASE_SECRET_KEY)) storageHeaders(SUPABASE_SECRET_KEY);
  if (isEnvConfigured(AUTH_SECRET)) requiredSecret("AUTH_SECRET", AUTH_SECRET);
  return "database";
}
