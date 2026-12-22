/**
 * Batas teks detail pin (judul, kategori, caption, nama pengunggah). Satu
 * sumber untuk form Buat Pin, validasi API unggah, dan dialog "Edit
 * postingan" admin. Modul ini bebas Zod agar aman diimpor komponen klien;
 * skema validasinya ada di ./metadata-schema.
 */
export const MEDIA_METADATA_LIMITS = {
  title: 120,
  category: 40,
  caption: 300,
  uploaderName: 60,
} as const;

/**
 * Nama pengunggah pin baru. Isian "Unggah sebagai" selalu menang, juga untuk
 * admin; admin yang mengosongkannya tercatat dengan namanya sendiri.
 */
export function resolveUploaderName(
  requested: string | null | undefined,
  adminName: string | null | undefined,
): string | null {
  return requested?.trim() || adminName?.trim() || null;
}

/** Nama pengunggah yang benar-benar diisi; `null` untuk kiriman anonim. */
export function namedUploader(raw: string | null | undefined): string | null {
  const name = raw?.trim();
  return name && !/^anon(im|ymous)$/i.test(name) ? name : null;
}
