import { actualStatus, isBusyStatus } from "@/lib/storage/status.mts";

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
  if (isBusyStatus(actual) || actual === 409) return { message: STORAGE_BUSY, retry: true };
  if (actual === 413 || /exceeded the maximum allowed size/i.test(body)) {
    return { message: STORAGE_TOO_LARGE, retry: false };
  }
  return { message: actual === 402 ? STORAGE_FULL : STORAGE_REJECTED, retry: false };
}
