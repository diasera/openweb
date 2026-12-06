"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Rail gulir horizontal bersama (Pola Sarang Laba-Laba):
 * - Scroll snap halus + tepi memudar otomatis (`.edge-fade-x`)
 * - Tombol panah Liquid Glass di desktop yang pintar (*edge-aware*):
 *   otomatis tersembunyi saat sudah mentok kiri atau kanan.
 * Dipakai oleh `MemberRail`, `MemoriesRail`, dan `MessageBoard`.
 */
export function HorizontalRail({
  children,
  className,
  trackClassName,
  arrowTopClassName = "top-1/2 -translate-y-1/2",
  prevLabel = "Geser ke kiri",
  nextLabel = "Geser ke kanan",
  showArrows = true,
}: {
  children: ReactNode;
  className?: string;
  trackClassName?: string;
  arrowTopClassName?: string;
  prevLabel?: string;
  nextLabel?: string;
  showArrows?: boolean;
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const [edges, setEdges] = useState({ left: false, right: false });

  const updateEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    const nextLeft = el.scrollLeft > 4;
    const nextRight = maxScroll > 4 && el.scrollLeft < maxScroll - 4;
    setEdges((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight },
    );
  }, []);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;

    let frame = 0;
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(updateEdges);
    };

    schedule();
    el.addEventListener("scroll", schedule, { passive: true });
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(schedule);
    observer?.observe(el);
    window.addEventListener("resize", schedule, { passive: true });

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("scroll", schedule);
      observer?.disconnect();
      window.removeEventListener("resize", schedule);
    };
  }, [showArrows, updateEdges]);

  function scrollByDir(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    el.scrollBy({
      left: dir * Math.max(260, el.clientWidth * 0.65),
      behavior: reduceMotion ? "auto" : "smooth",
    });
  }

  return (
    <div className={cn("group/rail relative", className)}>
      <div
        ref={scrollerRef}
        data-fade-left={edges.left ? "true" : "false"}
        data-fade-right={edges.right ? "true" : "false"}
        className={cn(
          "motion-horizontal-scroll no-scrollbar edge-fade-x flex overflow-x-auto",
          trackClassName,
        )}
      >
        {children}
      </div>

      {showArrows && edges.left && (
        <button
          type="button"
          onClick={() => scrollByDir(-1)}
          aria-label={prevLabel}
          className={cn(
            "glass-button text-foreground absolute -left-2 z-20 hidden size-9 place-items-center rounded-full opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid",
            arrowTopClassName,
          )}
        >
          <ChevronLeft className="size-4.5" aria-hidden="true" />
        </button>
      )}
      {showArrows && edges.right && (
        <button
          type="button"
          onClick={() => scrollByDir(1)}
          aria-label={nextLabel}
          className={cn(
            "glass-button text-foreground absolute -right-2 z-20 hidden size-9 place-items-center rounded-full opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid",
            arrowTopClassName,
          )}
        >
          <ChevronRight className="size-4.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
