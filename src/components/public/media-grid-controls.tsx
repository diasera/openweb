"use client";

import { Box, Grid2x2, Grid3x3 } from "lucide-react";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import type { MasonryDensity } from "@/components/ui/masonry";
import {
  matchesMediaAspect,
  type MediaAspectFilter,
  type MediaViewMode,
} from "@/lib/media/filter";
import { cn } from "@/lib/utils/cn";

export type { MediaAspectFilter, MediaViewMode };
export type MediaGridDensity = MasonryDensity;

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

export const matchesMediaAspectFilter = matchesMediaAspect;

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
        "flex w-full min-w-0 flex-wrap items-center justify-between gap-2 sm:flex-nowrap",
        className,
      )}
    >
      {showAspectFilter && aspect && onAspectChange ? (
        <LiquidPillScrubber
          scrollable
          size="compact"
          role="group"
          ariaLabel="Filter bentuk media"
          value={aspect}
          onChange={onAspectChange}
          options={MEDIA_ASPECT_OPTIONS.map((opt) => ({
            value: opt.value,
            label: opt.label,
          }))}
          className="max-w-full min-w-0"
        />
      ) : (
        <span />
      )}

      <LiquidPillScrubber
        size="compact"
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
