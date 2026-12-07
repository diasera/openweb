import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils/cn";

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
  density?: "comfortable" | "compact";
  mobileCols?: 1 | 2;
  itemCount?: number;
}) {
  const adaptiveDesktopCols =
    density === "comfortable" && itemCount !== undefined
      ? itemCount <= 1
        ? mobileCols === 1
          ? "md:[--masonry-columns:1] lg:[--masonry-columns:1] max-w-xl"
          : "md:[--masonry-columns:2] lg:[--masonry-columns:2]"
        : itemCount === 2
          ? "md:[--masonry-columns:2] lg:[--masonry-columns:2]"
          : itemCount === 3 || itemCount === 5 || itemCount === 6
            ? "md:[--masonry-columns:3] lg:[--masonry-columns:3]"
            : undefined
      : undefined;

  return (
    <div
      className={cn(
        "masonry",
        mobileCols === 1 && "[--masonry-columns:1] sm:[--masonry-columns:2]",
        density === "compact" &&
          "[--masonry-columns:3] [--masonry-gap:0.5rem] md:[--masonry-columns:4] md:[--masonry-gap:0.75rem] lg:[--masonry-columns:5]",
        adaptiveDesktopCols,
        className,
      )}
      {...props}
    />
  );
}
