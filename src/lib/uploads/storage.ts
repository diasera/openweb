/**
 * Aturan murni komunikasi browser ↔ Supabase Storage (endpoint TUS dan arti
 * respons penolakan). Dipisah dari client.ts agar dapat diuji tanpa browser.
 */

export const UPLOAD_INTERRUPTED = "Unggahan terputus. Periksa koneksi lalu coba lagi.";
export const STORAGE_TOO_LARGE =
  "Ukuran file melebihi batas penyimpanan situs ini. Coba file yang lebih kecil.";
export const STORAGE_REJECTED = "Gagal mengunggah file ke penyimpanan.";

/**
 * Batas bucket/Global file size limit Supabase (paket Free: 50 MB) bisa lebih
 * kecil dari UPLOAD_LIMITS. Storage menjawab 413 (atau 400 dengan pesan yang
 * sama pada versi lama); tampilkan alasan yang jelas, bukan "koneksi terputus".
 */
function isPayloadTooLarge(status: number, body: string | null | undefined) {
  return (
    status === 413 ||
    /payload too large|exceeded the maximum allowed size/i.test(body ?? "")
  );
}

/**
 * Pesan saat Storage menjawab tetapi menolak unggahan (ukuran, tanda tangan
 * kedaluwarsa, MIME). "Koneksi terputus" hanya untuk kegagalan jaringan.
 */
export function storageRejectionMessage(
  status: number,
  body: string | null | undefined,
): string {
  return isPayloadTooLarge(status, body) ? STORAGE_TOO_LARGE : STORAGE_REJECTED;
}

/**
 * Endpoint TUS untuk token `createSignedUploadUrl` (header `x-signature`).
 * `/upload/resumable` tanpa `/sign` mewajibkan JWT pengguna dan RLS, sehingga
 * berkas > 6 MB dari pengunjung anonim selalu ditolak. Host
 * `<ref>.storage.supabase.*` langsung ke Storage, lebih cepat untuk file besar.
 */
export function signedResumableUploadEndpoint(supabaseUrl: string): string {
  const endpoint = new URL(supabaseUrl);
  const isSupabasePlatformHost =
    /\.supabase\.(?:co|in|red)$/i.test(endpoint.hostname) &&
    !endpoint.hostname.includes(".storage.supabase.");

  if (isSupabasePlatformHost) {
    endpoint.hostname = endpoint.hostname.replace(
      ".supabase.",
      ".storage.supabase.",
    );
  }
  endpoint.pathname = "/storage/v1/upload/resumable/sign";
  endpoint.search = "";
  endpoint.hash = "";
  return endpoint.toString();
}
