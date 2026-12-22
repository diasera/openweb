"use client";

import type { MouseEvent } from "react";
import { LoaderCircle } from "lucide-react";
import { SharedMorph } from "@/components/motion";
import { SlideMedia, slideThumbnailSrc } from "@/components/ui/slide-media";
import { pinPhotoSizes, slideAspectRatio } from "@/lib/media/display";
import type { PinNeighbor } from "@/lib/media/pin-order";
import type { MediaSlide } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";
import { PhotoFrame, photoSize } from "./pin-photo";
import styles from "./pin.module.css";

/** Satu foto di rel panggung. */
export interface StageItem {
  slide: MediaSlide;
  ratio: number;
  /** Rasio panggung selama foto ini aktif. */
  stage: number;
  /** Terisi untuk foto milik pin lain di kedua ujung rel. */
  neighbor?: PinNeighbor;
}

export function neighborItem(neighbor: PinNeighbor | null): StageItem | null {
  if (!neighbor) return null;
  const { preview: slide, stage } = neighbor;
  return { slide, ratio: slideAspectRatio(slide), stage, neighbor };
}

export function StageSlide({
  item: { slide, ratio, stage, neighbor },
  index,
  count,
  title,
  morphName,
  active,
  last,
  near,
  preload,
  instant,
  waiting,
  videoMuted,
  onOpen,
}: {
  item: StageItem;
  index: number;
  /** Jumlah foto pin ini, tanpa tetangganya. */
  count: number;
  title: string;
  morphName: string;
  active: boolean;
  last: boolean;
  near: boolean;
  preload: boolean;
  instant: boolean;
  /** Halaman pin tetangga ini sedang dimuat. */
  waiting: boolean;
  videoMuted: boolean;
  onOpen: (event: MouseEvent) => void;
}) {
  // Foto kecilnya sudah dimuat untuk rel dan cahaya; ia tampil samar sampai foto utama tiba.
  const placeholder = near ? slideThumbnailSrc(slide) : null;
  const grouped = count > 1 && !neighbor;
  const place = `${index + 1} dari ${count}`;
  const media = (
    <SlideMedia
      slide={slide}
      alt={neighbor ? "" : count > 1 ? `${title} — ${place}` : title}
      sizes={pinPhotoSizes(ratio)}
      preload={preload}
      near={near}
      instant={instant}
      videoMuted={videoMuted || Boolean(neighbor)}
    />
  );

  return (
    <div
      data-slide-index={index}
      data-first={index === 0 || undefined}
      data-last={last || undefined}
      data-neighbor={neighbor ? (index < 0 ? "previous" : "next") : undefined}
      role={grouped ? "group" : undefined}
      aria-roledescription={grouped ? "slide" : undefined}
      aria-label={grouped ? place : undefined}
      inert={Boolean(neighbor)}
      className={cn(styles.slide, styles.sized)}
      style={photoSize({ ratio, stage })}
    >
      {/* Kartu galeri memperlihatkan sampul, jadi hanya sampul yang di-morph. */}
      <SharedMorph name={morphName} enabled={index === 0}>
        <PhotoFrame
          data-turning={index === 0 || last || Boolean(neighbor) || undefined}
          style={placeholder ? { backgroundImage: `url("${placeholder}")` } : undefined}
        >
          {neighbor || slide.type === "video" ? (
            media
          ) : (
            <button
              type="button"
              tabIndex={active ? undefined : -1}
              aria-label={count > 1 ? `Perbesar foto ${index + 1}` : "Perbesar foto"}
              onClick={onOpen}
              className="absolute inset-0 size-full cursor-zoom-in focus-visible:-outline-offset-4"
            >
              {media}
            </button>
          )}
          {neighbor && (
            <span
              data-turning
              data-waiting={waiting || undefined}
              className={cn(
                styles.name,
                "media-badge flex items-center gap-2 rounded-full px-3 py-1.5 text-footnote font-semibold",
              )}
            >
              {waiting && <LoaderCircle className="size-3.5 shrink-0 animate-spin" />}
              <span className="truncate">{neighbor.label}</span>
            </span>
          )}
        </PhotoFrame>
      </SharedMorph>
    </div>
  );
}
