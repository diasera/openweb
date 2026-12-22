"use client";

import { useEffect, useRef, type MouseEvent } from "react";
import { MotionLink } from "@/components/motion";
import { isPlainLinkClick } from "@/components/motion/motion-link";
import { SlideThumbnail } from "@/components/ui/slide-media";
import type { PinNeighbor, PinNeighbors } from "@/lib/media/pin-order";
import type { MediaSlide } from "@/lib/media/slides";
import { cn } from "@/lib/utils/cn";
import styles from "./pin.module.css";

/** Sebanyak ini masih muat berdampingan dengan kartu Berikutnya di ponsel. */
const THUMBS_THAT_FIT = 4;

/**
 * Rel foto kecil: seluruh foto pin ini dan kartu Pin berikutnya. Kartunya
 * selalu terlihat; kalau fotonya banyak, foto-fotonya yang digulir.
 */
export function PinRail({
  slides,
  active,
  neighbors,
  onSelect,
  onNext,
}: {
  slides: readonly MediaSlide[];
  active: number;
  neighbors: PinNeighbors;
  onSelect: (index: number) => void;
  onNext: () => void;
}) {
  const thumbsRef = useRef<HTMLDivElement>(null);
  const { previous, next } = neighbors;

  // Hanya relnya yang bergulir; `scrollIntoView` bisa ikut menggeser halaman.
  useEffect(() => {
    const list = thumbsRef.current;
    const thumb = list?.children[active];
    if (!list || !(thumb instanceof HTMLElement)) return;
    list.scrollTo({
      left: thumb.offsetLeft - (list.clientWidth - thumb.offsetWidth) / 2,
      top: thumb.offsetTop - (list.clientHeight - thumb.offsetHeight) / 2,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
    });
  }, [active]);

  function slideToNext(event: MouseEvent<HTMLAnchorElement>) {
    if (!isPlainLinkClick(event)) return;
    event.preventDefault();
    onNext();
  }

  return (
    <nav
      aria-label="Foto dan Pin lain"
      data-turning
      className={cn(styles.rail, styles.follow)}
    >
      {slides.length > 1 && (
        <div
          ref={thumbsRef}
          data-many={slides.length > THUMBS_THAT_FIT || undefined}
          className={cn(styles.thumbs, "no-scrollbar")}
        >
          {slides.map((slide, index) => (
            <button
              key={slide.id}
              type="button"
              aria-label={`Foto ${index + 1} dari ${slides.length}`}
              aria-current={index === active}
              onClick={() => onSelect(index)}
              className={styles.thumb}
            >
              <SlideThumbnail slide={slide} />
            </button>
          ))}
        </div>
      )}
      {next && (
        <MotionLink
          href={pinHref(next)}
          prefetch={false}
          onClick={slideToNext}
          className={cn(styles.next, "motion-pressable")}
        >
          <span className={styles.nextThumb}>
            <SlideThumbnail key={next.preview.id} slide={next.preview} />
          </span>
          <span className="grid min-w-0 leading-tight">
            <span className="text-muted text-caption2 font-medium">Berikutnya</span>
            <span className="truncate text-footnote font-semibold lg:sr-only">{next.label}</span>
          </span>
        </MotionLink>
      )}
      {/* Mundur cukup digeser atau panah kiri; tautannya untuk pembaca layar dan mesin pencari. */}
      {previous && (
        <MotionLink href={pinHref(previous)} prefetch={false} tabIndex={-1} className="sr-only">
          Sebelumnya: {previous.label}
        </MotionLink>
      )}
    </nav>
  );
}

export function pinHref(pin: Pick<PinNeighbor, "id">): `/pin/${string}` {
  return `/pin/${pin.id}`;
}
