/**
 * Bentuk pencarian yang stabil untuk tanda baca, kapital, diakritik, dan
 * sisa HTML. Dipakai pencocok nama anggota, pemilih tag, dan pustaka musik.
 */
export function normalizeSearchText(value: string) {
  return value
    .replace(/&nbsp;|&#160;|&#x0*a0;/gi, " ")
    .replace(/<[^>]*>/g, " ")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("id-ID")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

/** Kolom cari sederhana: potongan teks di salah satu bagian; kueri kosong = cocok. */
export function matchesSearchText(
  parts: ReadonlyArray<string | null | undefined>,
  query: string,
): boolean {
  const needle = normalizeSearchText(query);
  if (!needle) return true;
  return normalizeSearchText(parts.filter(Boolean).join(" ")).includes(needle);
}
