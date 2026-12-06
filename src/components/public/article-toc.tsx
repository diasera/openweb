"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown, ListTree } from "lucide-react";
import { SPRING_SHEET } from "@/components/motion/springs";
import type { ArticleHeading } from "@/lib/blog/toc";
import { cn } from "@/lib/utils/cn";

/**
 * Bilah progres baca tipis (2.5px) di tepi atas layar. Pada browser yang
 * mendukung CSS Scroll-Driven Animation (`animation-timeline: scroll()`),
 * animasi dijalankan murni di compositor tanpa listener JS; di browser lama
 * (Safari/Firefox tanpa dukungan), fallback pasif berbasis rAF menulis
 * `--reading-progress` langsung pada ref tanpa React re-render.
 */
export function ReadingProgressBar() {
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    if (
      typeof CSS !== "undefined" &&
      typeof CSS.supports === "function" &&
      CSS.supports("animation-timeline", "scroll()")
    ) {
      return;
    }

    let frame = 0;
    const update = () => {
      frame = 0;
      const scrollable =
        document.documentElement.scrollHeight - window.innerHeight;
      const ratio =
        scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0;
      bar.style.setProperty("--reading-progress", ratio.toFixed(4));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule, { passive: true });
    return () => {
      if (frame) cancelAnimationFrame(frame);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
    };
  }, []);

  return (
    <div
      ref={barRef}
      aria-hidden="true"
      className="motion-reading-progress pointer-events-none fixed inset-x-0 top-[var(--safe-top)] z-50 h-[3px] bg-linear-to-r from-primary via-accent to-primary shadow-[0_0_10px_rgb(var(--primary)/0.55)]"
    />
  );
}

/**
 * Daftar Isi (Table of Contents) editorial untuk artikel yang memiliki minimal
 * 2 subjudul. Melacak bagian yang sedang dibaca dengan IntersectionObserver.
 */
export function ArticleToc({ headings }: { headings: readonly ArticleHeading[] }) {
  const [open, setOpen] = useState(false);
  const [activeId, setActiveId] = useState<string>(() => headings[0]?.id ?? "");

  useEffect(() => {
    if (headings.length < 2) return;
    const elements = headings
      .map((item) => document.getElementById(item.id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible[0]?.target.id) {
          setActiveId(visible[0].target.id);
        }
      },
      { rootMargin: "-14% 0px -72% 0px", threshold: [0, 1] },
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, [headings]);

  if (headings.length < 2) return null;

  const activeHeading =
    headings.find((item) => item.id === activeId) ?? headings[0]!;

  return (
    <nav
      aria-label="Daftar isi artikel"
      className="glass-card relative mt-5 overflow-hidden rounded-2xl"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-13 w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-foreground/[0.04] dark:hover:bg-white/[0.05]"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="glass-well text-primary-readable grid size-8 shrink-0 place-items-center rounded-xl">
            <ListTree className="size-4" aria-hidden="true" />
          </span>
          <span className="min-w-0">
            <span className="block text-xs font-bold uppercase tracking-wider tabular-nums">
              Daftar Isi · {headings.length} bagian
            </span>
            {!open && (
              <span className="text-muted block truncate text-xs">
                {activeHeading.text}
              </span>
            )}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "text-muted size-4 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {open && (
          <m.ol
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={SPRING_SHEET}
            className="space-y-0.5 overflow-hidden border-t border-white/40 px-3 py-2.5 dark:border-white/10"
          >
            {headings.map((item, idx) => {
              const isCurrent = item.id === activeId;
              return (
                <li key={item.id}>
                  <a
                    href={`#${item.id}`}
                    onClick={() => {
                      setActiveId(item.id);
                    }}
                    className={cn(
                      "motion-pressable flex items-baseline gap-2 rounded-xl px-2.5 py-1.5 text-sm transition-colors",
                      item.depth === 1 && "pl-6 text-xs",
                      isCurrent
                        ? "border border-primary/25 bg-primary/12 text-primary-readable font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.5)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.1)]"
                        : "text-muted hover:bg-foreground/[0.05] hover:text-foreground dark:hover:bg-white/[0.06]",
                    )}
                  >
                    <span className="text-caption2 font-mono opacity-65 tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="min-w-0 flex-1">{item.text}</span>
                  </a>
                </li>
              );
            })}
          </m.ol>
        )}
      </AnimatePresence>
    </nav>
  );
}
