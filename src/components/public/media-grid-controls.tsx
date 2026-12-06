"use client";

import { Grid2x2, Grid3x3 } from "lucide-react";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";

export type MediaAspectFilter = "all" | "portrait" | "landscape" | "carousel";
export type MediaGridDensity = "comfortable" | "compact";

export const MEDIA_ASPECT_OPTIONS: ReadonlyArray<{
  value: MediaAspectFilter;
  label: string;
}> = [
  { value: "all", label: "Semua" },
  { value: "portrait", label: "Potret" },
  { value: "landscape", label: "Lanskap" },
  { value: "carousel", label: "Slide" },
];

export function matchesMediaAspectFilter(
  item: Pick<MediaWithSlideCount, "width" | "height" | "slide_count">,
  aspect: MediaAspectFilter,
): boolean {
  if (aspect === "all") return true;
  if (aspect === "carousel") return (item.slide_count ?? 1) > 1;
  if (!item.width || !item.height) return false;
  if (aspect === "portrait") return item.height > item.width * 1.06;
  return item.width > item.height * 1.06;
}

/**
 * Toolbar filter bentuk visual + sakelar kepadatan Masonry bersama untuk
 * halaman Galeri, detail Album, dan Koleksi Tersimpan (Pola Sarang Laba-Laba).
 * Keduanya ditenagai `LiquidPillScrubber` agar 100% seragam dengan fisika gel iOS 26.
 */
export function MediaGridControls({
  aspect,
  onAspectChange,
  density,
  onDensityChange,
  showAspectFilter = true,
  className,
}: {
  aspect?: MediaAspectFilter;
  onAspectChange?: (next: MediaAspectFilter) => void;
  density: MediaGridDensity;
  onDensityChange: (next: MediaGridDensity) => void;
  showAspectFilter?: boolean;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-nowrap items-center justify-between gap-2", className)}>
      {showAspectFilter && aspect && onAspectChange ? (
        <LiquidPillScrubber
          scrollable
          size="sm"
          role="group"
          ariaLabel="Filter bentuk media"
          value={aspect}
          onChange={onAspectChange}
          options={MEDIA_ASPECT_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
          className="min-w-0 flex-1"
        />
      ) : (
        <span />
      )}

      <LiquidPillScrubber
        size="sm"
        role="group"
        ariaLabel="Kepadatan tampilan grid"
        value={density}
        onChange={onDensityChange}
        options={[
          {
            value: "comfortable",
            ariaLabel: "Tampilan nyaman",
            label: <Grid2x2 className="size-4" aria-hidden="true" />,
          },
          {
            value: "compact",
            ariaLabel: "Tampilan padat",
            label: <Grid3x3 className="size-4" aria-hidden="true" />,
          },
        ]}
        className="shrink-0"
      />
    </div>
  );
}
