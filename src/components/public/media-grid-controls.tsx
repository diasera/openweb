"use client";

import { useCallback, useId, useRef } from "react";
import * as m from "motion/react-m";
import { Grid2x2, Grid3x3 } from "lucide-react";
import { LayoutPill, useLiquidScrub } from "@/components/motion";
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

const DENSITY_VALUES: readonly MediaGridDensity[] = ["comfortable", "compact"];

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
 * Sakelar kepadatan memakai `useLiquidScrub` agar seragam dengan fisika gel iOS 26.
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
  const id = useId();
  const densityTrackRef = useRef<HTMLDivElement>(null);
  const densityIndex = density === "compact" ? 1 : 0;

  const handleDensityCommit = useCallback(
    (index: number) => {
      const next = DENSITY_VALUES[index];
      if (next) onDensityChange(next);
    },
    [onDensityChange],
  );

  const densityScrub = useLiquidScrub(densityTrackRef, {
    activeIndex: densityIndex,
    itemSelector: "[data-density-index]",
    onCommit: handleDensityCommit,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.18,
  });

  return (
    <div className={cn("flex flex-nowrap items-center justify-between gap-2", className)}>
      {showAspectFilter && aspect && onAspectChange ? (
        <div
          role="group"
          aria-label="Filter bentuk media"
          className="no-scrollbar edge-fade-x flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto pr-2"
        >
          {MEDIA_ASPECT_OPTIONS.map((opt) => {
            const selected = aspect === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                aria-pressed={selected}
                onClick={() => onAspectChange(opt.value)}
                className={cn(
                  "motion-pressable relative min-h-9 shrink-0 rounded-full px-3.5 py-1.5 text-caption1 font-semibold transition-colors",
                  selected
                    ? "text-primary-readable"
                    : "glass-pill-subtle text-muted hover:text-foreground",
                )}
              >
                {selected && (
                  <LayoutPill
                    layoutId={`media-aspect-${id}`}
                    className="bg-primary/12 border-primary/25 border shadow-none"
                  />
                )}
                <span className="relative z-10">{opt.label}</span>
              </button>
            );
          })}
        </div>
      ) : (
        <span />
      )}

      <m.div
        ref={densityTrackRef}
        role="group"
        aria-label="Kepadatan tampilan grid"
        data-liquid-interactive
        data-scrubbing={densityScrub.dragging || undefined}
        data-lifted={densityScrub.lifted || undefined}
        {...densityScrub.handlers}
        style={{
          x: densityScrub.containerMotion.x,
          scaleX: densityScrub.containerMotion.scaleX,
          scaleY: densityScrub.containerMotion.scaleY,
          transformOrigin: densityScrub.containerOrigin,
        }}
        className="liquid-pill-track relative inline-flex shrink-0 touch-pan-y select-none items-center overflow-visible rounded-full p-0.5"
      >
        {densityScrub.ready && (
          <m.span
            aria-hidden="true"
            data-dragging={densityScrub.dragging ? "true" : "false"}
            data-lifted={densityScrub.lifted ? "true" : "false"}
            className={cn(
              "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
              densityScrub.lifted ? "z-20" : "z-0",
            )}
            style={{
              x: densityScrub.motionValues.x,
              y: densityScrub.motionValues.y,
              width: densityScrub.motionValues.width,
              height: densityScrub.motionValues.height,
              scaleX: densityScrub.motionValues.scaleX,
              scaleY: densityScrub.motionValues.scaleY,
            }}
          />
        )}

        <button
          type="button"
          data-density-index={0}
          aria-label="Tampilan nyaman"
          aria-pressed={density === "comfortable"}
          onClick={() => onDensityChange("comfortable")}
          className={cn(
            "motion-pressable relative z-10 grid size-9 place-items-center rounded-full transition-colors",
            densityScrub.previewIndex === 0
              ? "text-foreground"
              : "text-muted hover:text-foreground",
          )}
        >
          <Grid2x2 className="relative z-10 size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          data-density-index={1}
          aria-label="Tampilan padat"
          aria-pressed={density === "compact"}
          onClick={() => onDensityChange("compact")}
          className={cn(
            "motion-pressable relative z-10 grid size-9 place-items-center rounded-full transition-colors",
            densityScrub.previewIndex === 1
              ? "text-foreground"
              : "text-muted hover:text-foreground",
          )}
        >
          <Grid3x3 className="relative z-10 size-4" aria-hidden="true" />
        </button>

        {densityScrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: densityScrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 inline-flex items-center p-0.5 transition-opacity duration-150",
              densityScrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            <span className="grid size-9 place-items-center text-foreground">
              <Grid2x2 className="size-4 scale-[1.16]" aria-hidden="true" />
            </span>
            <span className="grid size-9 place-items-center text-foreground">
              <Grid3x3 className="size-4 scale-[1.16]" aria-hidden="true" />
            </span>
          </m.div>
        )}
      </m.div>
    </div>
  );
}
