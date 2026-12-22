"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import { useLiquidChartScrub, useSnapTrack } from "@/components/motion";
import type { MediaSlide } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";
import { pauseHiddenVideos, SlideArrow, SlideMedia } from "./slide-media";
import styles from "./media-carousel.module.css";

export interface MediaCarouselProps {
  slides: readonly MediaSlide[];
  /** Nama aksesibel carousel, mis. judul pin. */
  label: string;
  aspectRatio: number;
  sizes: string;
  fit?: "contain" | "cover";
  /** Signed URL/blob tidak boleh disimpan cache optimizer Next. */
  unoptimized?: boolean;
  videoMuted?: boolean;
  /** Mode terkontrol (composer): induk memilih slide aktif. */
  index?: number;
  onIndexChange?: (index: number) => void;
  className?: string;
  style?: CSSProperties;
}

/**
 * Carousel media berbingkai untuk moderasi admin dan pratinjau Buat Pin.
 * Halaman Pin memakai panggung selebar layar sendiri (components/public/pin)
 * di atas rel geser yang sama.
 */
export function MediaCarousel({
  slides,
  label,
  aspectRatio,
  sizes,
  fit = "contain",
  unoptimized = false,
  videoMuted = false,
  index,
  onIndexChange,
  className,
  style,
}: MediaCarouselProps) {
  const dotPillRef = useRef<HTMLDivElement>(null);
  const total = slides.length;
  const multiple = total > 1;
  const { trackRef, active, goTo, onKeyDown, trackProps } = useSnapTrack({
    total,
    onIndexChange,
  });

  const dotScrub = useLiquidChartScrub(dotPillRef, {
    itemSelector: "[data-dot-index]",
    axis: "x",
    disabled: !multiple,
    onSelectIndex: (idx) => goTo(idx, true),
  });

  // Induk mengganti slide aktif lewat thumbnail composer.
  const activeRef = useRef(active);
  useEffect(() => {
    activeRef.current = active;
  }, [active]);
  useEffect(() => {
    if (index !== undefined && index !== activeRef.current) goTo(index);
  }, [goTo, index]);

  useEffect(() => pauseHiddenVideos(trackRef.current, active), [active, trackRef]);

  return (
    <div
      className={cn(
        "group/slides bg-surface-2 relative isolate w-full overflow-hidden",
        className,
      )}
      style={{ aspectRatio, ...style }}
    >
      <div
        ref={trackRef}
        role="region"
        aria-roledescription={multiple ? "carousel" : undefined}
        aria-label={label}
        tabIndex={multiple ? 0 : undefined}
        onKeyDown={multiple ? onKeyDown : undefined}
        {...trackProps}
        className="snap-track absolute inset-0 flex overflow-x-auto"
      >
        {slides.map((slide, slideIndex) => (
          <div
            key={slide.id}
            data-slide-index={slideIndex}
            role={multiple ? "group" : undefined}
            aria-roledescription={multiple ? "slide" : undefined}
            aria-label={multiple ? `${slideIndex + 1} dari ${total}` : undefined}
            className="relative h-full w-full shrink-0"
          >
            <SlideMedia
              slide={slide}
              alt={multiple ? `${label} — ${slideIndex + 1} dari ${total}` : label}
              sizes={sizes}
              fit={fit}
              near={Math.abs(slideIndex - active) <= 1}
              unoptimized={unoptimized}
              videoMuted={videoMuted}
            />
          </div>
        ))}
      </div>

      {multiple && (
        <>
          <span
            key={active}
            aria-hidden="true"
            className={cn(
              styles.counter,
              styles.pager,
              "pointer-events-none absolute right-2.5 top-2.5 z-10 rounded-full px-2.5 py-1 text-caption1 font-semibold tabular-nums",
            )}
          >
            {active + 1}/{total}
          </span>
          <span className="sr-only" aria-live="polite">
            Slide {active + 1} dari {total}
          </span>

          {active > 0 && (
            <SlideArrow
              direction="previous"
              label="Slide sebelumnya"
              onClick={() => goTo(active - 1)}
            />
          )}
          {active < total - 1 && (
            <SlideArrow
              direction="next"
              label="Slide berikutnya"
              onClick={() => goTo(active + 1)}
            />
          )}

          <div
            ref={dotPillRef}
            {...dotScrub.handlers}
            data-scrubbing={dotScrub.scrubbing || undefined}
            className={cn(
              "media-badge absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 touch-none select-none items-center gap-1.5 rounded-full px-2.5 py-1.5 transition-transform duration-150",
              dotScrub.scrubbing && "scale-110",
            )}
          >
            {slides.map((slide, slideIndex) => (
              <button
                key={slide.id}
                type="button"
                tabIndex={-1}
                data-dot-index={slideIndex}
                aria-label={`Ke slide ${slideIndex + 1}`}
                aria-current={slideIndex === active}
                onClick={() => goTo(slideIndex)}
                className={styles.dot}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
