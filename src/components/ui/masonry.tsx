import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

/** `panel` = kolom samping halaman Pin: dua kolom di laptop. */
export type MasonryDensity = "comfortable" | "compact" | "panel";

function desktopColumns(count?: number) {
  if (count === undefined) return;
  if (count <= 2) return 2;
  if (count === 3 || count === 5 || count === 6) return 3;
}

/** Lebar slot foto mengikuti padding pageMainClass, celah dan kolom .masonry. */
export function masonryImageSizes(density: MasonryDensity, count: number) {
  const compact = density === "compact";
  const panel = density === "panel";
  const columns = density === "comfortable" ? desktopColumns(count) : undefined;
  const mobile = compact
    ? "calc((min(100vw, 42rem) - 3rem) / 3)"
    : "min(calc(-1.375rem + 50vw), 19.625rem)";
  // Lebar maksimum per breakpoint sebagai cadangan saat sizes="auto" tidak tersedia.
  const tablet = compact ? 207 : panel ? 214 : columns === 2 ? 424 : 278;
  const desktop = compact
    ? 212
    : panel
      ? 194
      : columns === 2
        ? 544
        : columns === 3
          ? 358
          : 264;
  return `(max-width: 767px) ${mobile}, (max-width: 1023px) ${tablet}px, ${desktop}px`;
}

/**
 * Grid masonry ala galeri masonry tanpa library (utility `masonry` di globals.css:
 * grid-lanes bila didukung, CSS columns sebagai fallback).
 * - `mobileCols={1}` mencegah kartu berteks panjang/metadata (seperti Pesan)
 *   terjepit di layar 390px.
 * - `itemCount` menyesuaikan jumlah kolom desktop agar 2/3/5/6 item tidak
 *   meninggalkan kolom kosong menganga.
 */
export function Masonry({
  density = "comfortable",
  mobileCols = 2,
  itemCount,
  className,
  ...props
}: HTMLAttributes<HTMLDivElement> & {
  density?: MasonryDensity;
  mobileCols?: 1 | 2;
  itemCount?: number;
}) {
  const columns = density === "comfortable" ? desktopColumns(itemCount) : undefined;

  return (
    <div
      className={cn(
        "masonry",
        mobileCols === 1 && "[--masonry-columns:1] sm:[--masonry-columns:2]",
        density === "compact" &&
          "[--masonry-columns:3] [--masonry-gap:0.5rem] md:[--masonry-columns:4] md:[--masonry-gap:0.75rem] lg:[--masonry-columns:5]",
        density === "panel" && "md:[--masonry-gap:0.75rem] lg:[--masonry-columns:2]",
        columns === 2 &&
          (mobileCols === 1 && itemCount === 1
            ? "md:[--masonry-columns:1] lg:[--masonry-columns:1] max-w-xl"
            : "md:[--masonry-columns:2] lg:[--masonry-columns:2]"),
        columns === 3 && "md:[--masonry-columns:3] lg:[--masonry-columns:3]",
        className,
      )}
      {...props}
    />
  );
}
