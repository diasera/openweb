import { delay } from "./concurrency";

/**
 * Unduh kode yang baru dibutuhkan sekarang. Pemanggilnya menampilkan pesan
 * galat apa adanya, sedangkan pesan bawaan unduhan yang gagal berisi alamat
 * berkas dan nomor modul.
 */
export async function loadOnDemand<T>(download: () => Promise<T>): Promise<T> {
  try {
    return await download();
  } catch (cause) {
    throw new Error("Belum bisa dimuat. Periksa koneksi lalu coba lagi.", { cause });
  }
}

/** Untuk bagian yang tanpanya halaman tidak utuh: dicoba lagi sampai berhasil. */
export async function loadUntilReady<T>(download: () => Promise<T>): Promise<T> {
  for (let wait = 1_000; ; wait = Math.min(wait * 2, 30_000)) {
    try {
      return await download();
    } catch {
      await delay(wait);
    }
  }
}
