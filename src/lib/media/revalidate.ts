import "server-only";
import { revalidatePath, revalidateTag } from "next/cache";
import { adminFeatureHref } from "@/lib/constants";
import { MUSIC_LIBRARY_TAG } from "@/lib/music/types";
import { pinSocialCardPath } from "@/lib/seo/media";
import { revalidateSeoIndexes } from "@/lib/seo/revalidate";

/** Antrean dan daftar moderasi admin; cukup untuk kiriman yang masih pending. */
export function revalidateMediaAdminPages() {
  revalidatePath("/profil/media");
  revalidatePath("/profil");
}

/**
 * Lagu kiriman masuk pustaka: pemilih musik memuatnya di kunjungan berikutnya.
 * Playlist latar tidak berubah, jadi cache seluruh halaman dibiarkan.
 */
export function revalidateMusicLibrary() {
  revalidateTag(MUSIC_LIBRARY_TAG, { expire: 0 });
  revalidatePath(adminFeatureHref("music"));
}

/**
 * Daftar tunggal halaman yang menampilkan media. Dipakai moderasi, unggah,
 * dan edit postingan: halaman publik ber-ISR 30–60 detik, jadi halaman yang terlewat
 * tetap menayangkan pin yang sudah ditolak/dihapus (gambarnya pun sudah
 * kembali ke inbox privat sehingga tampil rusak).
 */
export function revalidateMediaPages(mediaId?: string) {
  revalidateTag("wrapped", "max");
  revalidateMediaAdminPages();
  revalidatePath("/");
  revalidatePath("/galeri");
  // Sampul dan jumlah album dihitung dari media yang disetujui.
  revalidatePath("/album");
  revalidatePath("/album/[slug]", "page");
  // Riwayat aktivitas anggota memuat media yang menyebut namanya.
  revalidatePath("/profil/[slug]", "page");
  if (mediaId) {
    revalidatePath(`/pin/${mediaId}`);
    // Kartu sosial pin memuat judulnya dan menjadi thumbnail video.
    revalidatePath(pinSocialCardPath(mediaId));
  }
  // Pin terbit/ditarik menambah/menghapus URL /pin/… di sitemap.
  revalidateSeoIndexes();
}
