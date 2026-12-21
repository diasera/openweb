/**
 * Escape teks untuk dokumen XML buatan sendiri (RSS, sitemap). Generator
 * sitemap Next tidak meng-escape nilai, jadi caption berisi `&` atau `<`
 * akan membuat seluruh /sitemap.xml tidak terbaca mesin pencari.
 */
export function xmlEscape(value: string): string {
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}
