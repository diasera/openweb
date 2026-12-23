export const NOT_A_STORAGE_KEY =
  "Itu bukan kunci rahasia Supabase. Pakai kunci berawalan sb_secret_ dari dasbor Supabase, Settings → API Keys.";

export const isStorageKey = (key: string): boolean => /^sb_secret_[\w-]+$/.test(key.trim());

/**
 * Header kunci server untuk Supabase Storage. Kuncinya (`sb_secret_…`) bukan
 * JWT: ditaruh di `Authorization` akan ditolak, jadi hanya lewat `apikey`.
 */
export function storageHeaders(key: string): { apikey: string } {
  if (!isStorageKey(key)) throw new Error(NOT_A_STORAGE_KEY);
  return { apikey: key.trim() };
}
