"use client";

import Image from "next/image";
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Minus,
  Pause,
  Play,
  Plus,
  X,
} from "lucide-react";
import type { MediaSlide } from "@/lib/media/slides";
import { MotionLink } from "@/components/motion";
import { gradientCss } from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";

export function LightboxHeader({
  label,
  safeIndex,
  total,
  multiple,
  playing,
  slideProgress,
  detailHref,
  onTogglePlay,
  onClose,
}: {
  label: string;
  safeIndex: number;
  total: number;
  multiple: boolean;
  playing: boolean;
  slideProgress: number;
  detailHref?: string;
  onTogglePlay: () => void;
  onClose: () => void;
}) {
  return (
    <header
      className="pointer-events-none relative z-20 flex shrink-0 flex-col gap-2 px-4 pb-2"
      style={{ paddingTop: "max(0.75rem, var(--safe-top))" }}
    >
      {multiple && playing && (
        <div
          aria-hidden="true"
          className="h-0.5 w-full overflow-hidden rounded-full bg-white/15"
        >
          <div
            className="h-full origin-left bg-white/90 transition-[transform] duration-100 linear"
            style={{ transform: `scaleX(${Math.max(0, Math.min(1, slideProgress))})` }}
          />
        </div>
      )}

      <div className="flex items-center justify-between gap-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2">
          {multiple && (
            <span className="rounded-full border border-white/15 bg-black/45 px-3 py-1.5 text-caption1 font-semibold tabular-nums backdrop-blur-xl">
              {safeIndex + 1} / {total}
            </span>
          )}
          <p className="hidden truncate rounded-full border border-white/12 bg-black/35 px-3.5 py-1.5 text-xs font-medium text-white/90 backdrop-blur-xl sm:block sm:max-w-md">
            {label}
          </p>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {multiple && (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={playing ? "Jeda slideshow" : "Putar slideshow otomatis"}
              aria-pressed={playing}
              title={playing ? "Jeda slideshow (Spasi)" : "Slideshow otomatis (Spasi)"}
              className={cn(
                "motion-pressable grid size-10 shrink-0 place-items-center rounded-full border border-white/18 bg-black/45 text-white backdrop-blur-xl hover:bg-white/15",
                playing && "border-white/40 bg-white/20",
              )}
            >
              {playing ? (
                <Pause className="size-4.5" aria-hidden="true" />
              ) : (
                <Play className="size-4.5 fill-current" aria-hidden="true" />
              )}
            </button>
          )}
          {detailHref && (
            <MotionLink
              href={detailHref}
              onClick={onClose}
              aria-label="Buka halaman detail media"
              title="Buka halaman detail"
              className="motion-pressable grid size-10 shrink-0 place-items-center rounded-full border border-white/18 bg-black/45 text-white backdrop-blur-xl hover:bg-white/15"
            >
              <ExternalLink className="size-4.5" aria-hidden="true" />
            </MotionLink>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup tampilan layar penuh"
            className="motion-pressable grid size-10 shrink-0 place-items-center rounded-full border border-white/18 bg-black/45 text-white backdrop-blur-xl hover:bg-white/15"
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}

export function LightboxFooter({
  slides,
  safeIndex,
  total,
  multiple,
  isPhoto,
  zoomPercent,
  canZoomOut,
  canZoomIn,
  bypassForUrl,
  onSelectSlide,
  onZoomStep,
  onResetZoom,
}: {
  slides: readonly MediaSlide[];
  safeIndex: number;
  total: number;
  multiple: boolean;
  isPhoto: boolean;
  zoomPercent: number;
  canZoomOut: boolean;
  canZoomIn: boolean;
  bypassForUrl: (url: string) => boolean;
  onSelectSlide: (index: number) => void;
  onZoomStep: (delta: number) => void;
  onResetZoom: () => void;
}) {
  return (
    <footer
      className="pointer-events-none relative z-20 flex shrink-0 flex-col items-center gap-2.5 px-4 pt-2"
      style={{ paddingBottom: "max(0.85rem, var(--safe-bottom))" }}
    >
      {multiple && (
        <div
          role="listbox"
          aria-label="Pilih slide"
          className="pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto rounded-2xl border border-white/12 bg-black/40 p-1.5 backdrop-blur-xl"
        >
          {slides.map((slide, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="option"
                aria-selected={active}
                aria-label={`Slide ${idx + 1} dari ${total}`}
                onClick={() => onSelectSlide(idx)}
                className={cn(
                  "motion-pressable relative size-10 shrink-0 overflow-hidden rounded-lg border transition-all",
                  active
                    ? "scale-105 border-white ring-2 ring-white/40"
                    : "border-white/15 opacity-55 hover:opacity-90",
                )}
              >
                {!slide.url ? (
                  <span
                    className="block size-full"
                    style={{ background: gradientCss(slide.id) }}
                  />
                ) : slide.type === "video" ? (
                  <span className="grid size-full place-items-center bg-white/10 text-white">
                    <Film className="size-4" aria-hidden="true" />
                  </span>
                ) : (
                  <Image
                    src={slide.url}
                    alt=""
                    fill
                    sizes="44px"
                    quality={40}
                    unoptimized={bypassForUrl(slide.url)}
                    draggable={false}
                    className="object-cover"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {multiple && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/45 p-1 backdrop-blur-xl sm:hidden">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => onSelectSlide(safeIndex - 1)}
              aria-label="Media sebelumnya"
              className="motion-pressable grid size-8 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <span className="px-2 text-caption1 font-semibold tabular-nums">
              {safeIndex + 1}/{total}
            </span>
            <button
              type="button"
              disabled={safeIndex === total - 1}
              onClick={() => onSelectSlide(safeIndex + 1)}
              aria-label="Media berikutnya"
              className="motion-pressable grid size-8 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}

        {isPhoto && (
          <div className="pointer-events-auto flex items-center gap-1 rounded-full border border-white/15 bg-black/45 p-1 backdrop-blur-xl">
            <button
              type="button"
              disabled={!canZoomOut}
              onClick={() => onZoomStep(-0.5)}
              aria-label="Perkecil tampilan"
              className="motion-pressable grid size-8 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"
            >
              <Minus className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onResetZoom}
              aria-label="Atur ulang perbesaran ke 100 persen"
              className="motion-pressable min-w-14 rounded-full px-2.5 py-1 text-center text-caption1 font-semibold tabular-nums hover:bg-white/15"
            >
              {zoomPercent}%
            </button>
            <button
              type="button"
              disabled={!canZoomIn}
              onClick={() => onZoomStep(0.5)}
              aria-label="Perbesar tampilan"
              className="motion-pressable grid size-8 place-items-center rounded-full hover:bg-white/15 disabled:opacity-30"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      <span className="sr-only" aria-live="polite">
        {multiple ? `Slide ${safeIndex + 1} dari ${total}, ` : ""}
        perbesaran {zoomPercent} persen
      </span>
    </footer>
  );
}
