/**
 * Bentuk nilai yang diterima kode situs, sama untuk server sungguhan (`pg`)
 * maupun database uji (PGlite). Nomor tipenya tetap milik PostgreSQL.
 */
const INT8 = 20;
const TIMESTAMPTZ = 1184;

/**
 * `2026-12-16 05:12:33.123456+00` → `2026-12-16T05:12:33.123456+00:00`.
 *
 * Waktu tetap berupa teks sampai mikrodetik: `Date` memotongnya ke milidetik,
 * padahal nilai yang sama dikirim balik untuk mendeteksi perubahan bersamaan.
 */
export function isoTimestamp(value: string): string {
  return value.replace(" ", "T").replace(/([+-]\d{2})$/, "$1:00");
}

/** Dipakai sebagai `parsers` PGlite dan `types.getTypeParser` milik `pg`. */
export const VALUE_PARSERS: Readonly<Record<number, (value: string) => unknown>> = {
  // Jumlah baris dan hitungan; jauh di bawah batas aman Number.
  [INT8]: Number,
  [TIMESTAMPTZ]: isoTimestamp,
};
