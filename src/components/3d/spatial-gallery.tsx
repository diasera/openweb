"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Film,
  ImageIcon,
  Layers,
} from "lucide-react";
import { MotionLink } from "@/components/motion";
import { IconButton } from "@/components/ui/icon-button";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";
import { MediaPreview } from "@/components/ui/media-preview";
import { LazyGalleryStage } from "./lazy-3d";
import { useGraphics } from "./graphics-provider";
import { clamp } from "./math";

/** Kontrol, tautan, dan pilihan kartu bertahan saat mesin grafis berganti. */
export function SpatialGallery({
  items,
  className,
}: {
  items: MediaWithSlideCount[];
  className?: string;
}) {
  const { enabled } = useGraphics();
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const clampedIndex = Math.min(activeIndex, Math.max(0, items.length - 1));
  const activeItem = items[clampedIndex] ?? items[0];

  const filmstripRef = useRef<HTMLDivElement>(null);

  function jumpTo(next: number) {
    setActiveIndex(clamp(next, 0, Math.max(0, items.length - 1)));
  }

  // Jaga agar thumbnail aktif di filmstrip bawah selalu terlihat
  useEffect(() => {
    const strip = filmstripRef.current;
    if (!strip) return;
    const btn = strip.querySelector<HTMLElement>(`[data-strip-idx="${clampedIndex}"]`);
    btn?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
      block: "nearest",
      inline: "center",
    });
  }, [clampedIndex]);

  const counterText = useMemo(() => {
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${pad(clampedIndex + 1)} / ${pad(items.length)}`;
  }, [clampedIndex, items.length]);

  if (!activeItem) return null;

  /** Pengganti panggung 3D di mode hemat, atau saat mesin 3D gagal diunduh. */
  const lightCard = (
    <MotionLink
      href={`/pin/${activeItem.id}`}
      prefetch={false}
      aria-label={`Buka ${activeItem.title || "media"}`}
      className="motion-pressable bg-surface-2 relative block aspect-4/5 h-3/4 max-w-[90%] overflow-hidden rounded-pin shadow-lg"
    >
      <MediaPreview
        media={activeItem}
        alt=""
        sizes="(min-width: 640px) 264px, 216px"
        seed={activeItem.id}
      />
    </MotionLink>
  );

  return (
    <section
      aria-label="Galeri Spasial 3D"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === "ArrowRight") {
          event.preventDefault();
          jumpTo(clampedIndex + 1);
        } else if (event.key === "ArrowLeft") {
          event.preventDefault();
          jumpTo(clampedIndex - 1);
        } else if (event.key === "Home") {
          event.preventDefault();
          jumpTo(0);
        } else if (event.key === "End") {
          event.preventDefault();
          jumpTo(items.length - 1);
        } else if (event.key === "Enter" && event.target === event.currentTarget) {
          event.preventDefault();
          router.push(`/pin/${activeItem.id}` as Route);
        }
      }}
      className={cn(
        "glass-card-flat relative overflow-hidden rounded-[2rem] outline-none focus-visible:ring-2 focus-visible:ring-primary",
        className,
      )}
    >
      {/* Micro-HUD atas yang sangat tenang & presisi */}
      <div className="pointer-events-none absolute inset-x-4 top-3.5 z-10 flex items-center justify-between gap-2 sm:inset-x-5">
        <span className="glass-pill-subtle inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption2 font-semibold tabular-nums">
          <span aria-hidden="true" className="bg-primary size-1.5 rounded-full" />
          <span>{counterText}</span>
        </span>
        <span className="glass-pill-subtle text-muted hidden rounded-full px-3 py-1 text-caption2 font-medium sm:inline-flex">
          {enabled ? "Geser melengkung · Klik kartu tengah untuk buka" : "Tampilan ringan · Pilih kartu untuk membuka"}
        </span>
      </div>

      <div className="relative grid h-[22.5rem] w-full place-items-center sm:h-[27.5rem]">
        {enabled ? (
          <LazyGalleryStage
            items={items}
            activeIndex={clampedIndex}
            onChange={setActiveIndex}
            whenFailed={lightCard}
          />
        ) : (
          lightCard
        )}
      </div>

      {/* Detail, navigasi, dan pratinjau kartu. */}
      <div className="border-border/60 border-t px-4 py-3.5 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              {activeItem.category && (
                <span className="glass-pill-subtle text-primary-readable rounded-full px-2 py-0.5 text-[0.68rem] font-semibold">
                  {activeItem.category}
                </span>
              )}
              {activeItem.type === "video" && (
                <span className="glass-pill-subtle text-muted inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-medium">
                  <Film className="size-3" aria-hidden="true" />
                  Video
                </span>
              )}
              {(activeItem.slide_count ?? 1) > 1 && (
                <span className="glass-pill-subtle text-muted inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.68rem] font-medium">
                  <Layers className="size-3" aria-hidden="true" />
                  {activeItem.slide_count} slide
                </span>
              )}
            </div>
            <h2 className="font-display mt-1 truncate text-base font-bold sm:text-lg">
              {activeItem.title || activeItem.caption || "Momen Bersama"}
            </h2>
            {activeItem.uploader_name && (
              <p className="text-muted truncate text-caption1">
                oleh {activeItem.uploader_name}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <IconButton
              disabled={clampedIndex <= 0}
              onClick={() => jumpTo(clampedIndex - 1)}
              aria-label="Kartu sebelumnya"
              className="disabled:opacity-40"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </IconButton>
            <IconButton
              disabled={clampedIndex >= items.length - 1}
              onClick={() => jumpTo(clampedIndex + 1)}
              aria-label="Kartu berikutnya"
              className="disabled:opacity-40"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </IconButton>
            <MotionLink
              href={`/pin/${activeItem.id}`}
              className="gloss bg-primary text-primary-foreground inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-xs font-semibold shadow-sm"
            >
              <span>Buka Pin</span>
              <ArrowUpRight className="size-3.5" aria-hidden="true" />
            </MotionLink>
          </div>
        </div>

        {/* Filmstrip Thumbnail Scrubber */}
        {items.length > 1 && (
          <div
            ref={filmstripRef}
            role="tablist"
            aria-label="Lompat cepat media galeri 3D"
            className="no-scrollbar mt-3 flex snap-x snap-proximity gap-2 overflow-x-auto pb-0.5"
          >
            {items.map((item, idx) => {
              const selected = idx === clampedIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  data-strip-idx={idx}
                  onClick={() => jumpTo(idx)}
                  aria-label={`Pilih ${item.title || `media ${idx + 1}`}`}
                  className={cn(
                    "relative h-12 w-10 shrink-0 snap-center overflow-hidden rounded-xl border transition-all duration-200",
                    selected
                      ? "border-primary ring-primary/40 scale-105 opacity-100 ring-2"
                      : "border-white/25 opacity-60 hover:opacity-95",
                  )}
                >
                  {item.type === "photo" && item.url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.url}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="liquid-gradient grid h-full w-full place-items-center text-white">
                      {item.type === "video" ? (
                        <Film className="size-3.5" aria-hidden="true" />
                      ) : (
                        <ImageIcon className="size-3.5" aria-hidden="true" />
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
