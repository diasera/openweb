import { usesTemplateName } from "@/lib/site-config/client";

/** Lambang Ubin: ubin-ubin galeri yang menyusun huruf R, di kisi 120 × 120. */
const TILES = [
  "M21 12H38A7 7 0 0 1 45 19V59A7 7 0 0 1 38 66H21A7 7 0 0 1 14 59V19A7 7 0 0 1 21 12Z",
  "M58 12H79A27 27 0 0 1 79 66H58A7 7 0 0 1 51 59V19A7 7 0 0 1 58 12Z",
  "M21 72H38A7 7 0 0 1 45 79V101A7 7 0 0 1 38 108H21A7 7 0 0 1 14 101V79A7 7 0 0 1 21 72Z",
  "M58 72H70A36 36 0 0 1 106 108H58A7 7 0 0 1 51 101V79A7 7 0 0 1 58 72Z",
];

/**
 * Tanda situs yang belum mengunggah logo: huruf depan namanya, atau lambang
 * Ubin selama namanya masih bawaan. Ukuran hurufnya mengikuti wadah; `size`
 * adalah ukuran lambangnya dalam piksel. Dipakai juga oleh gambar buatan
 * server (`next/og`), jadi tanpa kelas CSS.
 */
export function SiteGlyph({ name, size }: { name: string; size: number }) {
  if (!usesTemplateName(name)) return name.trim().charAt(0).toLocaleUpperCase("id-ID") || "·";
  return (
    <svg viewBox="0 0 120 120" width={size} height={size} fill="currentColor" aria-hidden="true">
      {TILES.map((tile) => (
        <path key={tile} d={tile} />
      ))}
    </svg>
  );
}
