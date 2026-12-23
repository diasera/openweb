/**
 * Aturan murni komunikasi browser ↔ Supabase Storage (endpoint TUS dan arti
 * jawabannya). Dipisah dari client.ts agar dapat diuji tanpa browser.
 */

export const UPLOAD_INTERRUPTED =
  "Unggahan terputus. Periksa koneksi lalu coba lagi; yang sudah terkirim tidak diulang.";
export const STORAGE_BUSY = "Penyimpanan sedang sibuk. Coba lagi sebentar lagi.";
export const STORAGE_TOO_LARGE =
  "Ukuran file melebihi batas penyimpanan situs ini. Coba file yang lebih kecil.";
export const STORAGE_FULL =
  "Kuota penyimpanan situs ini sedang habis. Beri tahu pengelola situs.";
export const STORAGE_REJECTED = "Gagal mengunggah file ke penyimpanan.";

export interface UploadProblem {
  message: string;
  /** Layak dicoba lagi dengan izin yang sama. */
  retry: boolean;
}

/** Hampir semua penolakan Storage berstatus 400; status aslinya ada di dalam isinya. */
function actualStatus(status: number, body: string): number {
  try {
    return Number(JSON.parse(body).statusCode) || status;
  } catch {
    return status;
  }
}

/**
 * Arti jawaban Storage atas unggahan dari peramban: mengapa belum berhasil,
 * atau `null` bila ternyata sudah tersimpan. Status 0 = tidak ada jawaban.
 */
export function uploadProblem(status: number, body: string): UploadProblem | null {
  // Path-nya acak dan izinnya hanya kita yang pegang: yang sudah ada di sana
  // adalah kiriman kita sendiri, yang jawabannya hilang di jalan.
  if (/already exists/i.test(body)) return null;
  if (status < 300) return { message: UPLOAD_INTERRUPTED, retry: true };

  const actual = actualStatus(status, body);
  // 409 = potongan sebelumnya masih diproses; posisinya ditanyakan lagi saat diulang.
  if (actual >= 500 || [408, 409, 423, 429].includes(actual)) {
    return { message: STORAGE_BUSY, retry: true };
  }
  // Paket Free membatasi 50 MB, bisa lebih kecil dari UPLOAD_LIMITS.
  if (actual === 413 || /exceeded the maximum allowed size/i.test(body)) {
    return { message: STORAGE_TOO_LARGE, retry: false };
  }
  return { message: actual === 402 ? STORAGE_FULL : STORAGE_REJECTED, retry: false };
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
