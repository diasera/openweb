"use client";

import { Box, Grid2x2, Grid3x3 } from "lucide-react";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";

export type MediaAspectFilter = "all" | "portrait" | "landscape" | "carousel";
export type MediaGridDensity = "comfortable" | "compact";
export type MediaViewMode = "grid" | "3d";

type CombinedLayoutValue = MediaGridDensity | "3d";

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
 * Toolbar filter bentuk visual + sakelar tata letak Masonry / Spasial 3D bersama
 * untuk halaman Galeri, detail Album, dan Koleksi Tersimpan (Pola Sarang Laba-Laba).
 * Ditenagai `LiquidPillScrubber` agar 100% seragam dengan fisika gel optik modern.
 */
export function MediaGridControls({
  aspect,
  onAspectChange,
  density,
  onDensityChange,
  viewMode = "grid",
  onViewModeChange,
  showAspectFilter = true,
  className,
}: {
  aspect?: MediaAspectFilter;
  onAspectChange?: (next: MediaAspectFilter) => void;
  density: MediaGridDensity;
  onDensityChange: (next: MediaGridDensity) => void;
  viewMode?: MediaViewMode;
  onViewModeChange?: (next: MediaViewMode) => void;
  showAspectFilter?: boolean;
  className?: string;
}) {
  const layoutValue: CombinedLayoutValue =
    onViewModeChange && viewMode === "3d" ? "3d" : density;

  function handleLayoutChange(next: CombinedLayoutValue) {
    if (next === "3d") {
      onViewModeChange?.("3d");
      return;
    }
    onViewModeChange?.("grid");
    onDensityChange(next);
  }

  const layoutOptions: Array<{
    value: CombinedLayoutValue;
    ariaLabel: string;
    label: React.ReactNode;
  }> = [
    {
      value: "comfortable",
      ariaLabel: "Tampilan grid nyaman",
      label: <Grid2x2 className="size-4" aria-hidden="true" />,
    },
    {
      value: "compact",
      ariaLabel: "Tampilan grid padat",
      label: <Grid3x3 className="size-4" aria-hidden="true" />,
    },
    ...(onViewModeChange
      ? [
          {
            value: "3d" as const,
            ariaLabel: "Tampilan Galeri Spasial 3D",
            label: (
              <span className="inline-flex items-center gap-1 font-semibold">
                <Box className="size-3.5" aria-hidden="true" />
                <span>3D</span>
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <div
      className={cn(
        "flex w-full min-w-0 flex-nowrap items-center justify-between gap-2",
        className,
      )}
    >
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
        ariaLabel={onViewModeChange ? "Mode tampilan galeri" : "Kepadatan tampilan grid"}
        value={layoutValue}
        onChange={handleLayoutChange}
        options={layoutOptions}
        className="shrink-0"
      />
    </div>
  );
}
