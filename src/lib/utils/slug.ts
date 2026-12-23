/** Normalisasi Unicode bersama sebelum aturan slug per-domain diterapkan. */
export function normalizeSlugSource(text: string): string {
  return text
    .trim()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

/** Ubah judul menjadi slug URL yang aman; `fallback` untuk judul tanpa huruf Latin. */
export function slugify(text: string, fallback = "artikel"): string {
  return (
    normalizeSlugSource(text)
      .replace(/[^a-z0-9\s-]/g, "")
      .replace(/\s+/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 80)
      // Potongan 80 karakter bisa jatuh tepat setelah tanda hubung.
      .replace(/-+$/, "") || fallback
  );
}

/**
 * Apakah `slug` adalah `base` atau `base-<angka>` (suffix anti-bentrok maupun
 * cap waktu cadangan). Dipakai agar slug yang sedang dipakai tidak berpindah
 * hanya karena varian yang lebih pendek kebetulan kosong lagi.
 */
function isSlugVariantOf(slug: string, base: string): boolean {
  if (slug === base) return true;
  const suffix = slug.startsWith(`${base}-`) ? slug.slice(base.length + 1) : "";
  return suffix !== "" && /^\d+$/.test(suffix);
}

/**
 * Slug pertama yang belum dipakai: base, base-2, base-3, dst. `current` (slug
 * yang sedang diedit) dipertahankan selama masih varian judulnya, supaya
 * alamatnya tidak berpindah tanpa sebab.
 */
export function firstFreeSlug(
  base: string,
  taken: ReadonlySet<string>,
  current?: string | null,
): string {
  if (current && !taken.has(current) && isSlugVariantOf(current, base)) return current;
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

const MAX_PREVIOUS_SLUGS = 20;

/** Riwayat slug untuk pengalihan URL lama: terbaru dulu, unik, tanpa slug aktif. */
export function withPreviousSlug(
  history: readonly string[] | null | undefined,
  previous: string,
  next: string,
): string[] {
  return [...new Set([previous, ...(history ?? [])])]
    .filter((slug) => slug && slug !== next)
    .slice(0, MAX_PREVIOUS_SLUGS);
}
