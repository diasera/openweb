"use client";

import { useCallback, useMemo, useRef } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { MotionLink, useLiquidScrub } from "@/components/motion";
import { buildQueryHref } from "@/lib/utils/url";
import { cn } from "@/lib/utils/cn";

/**
 * Baris filter kategori berbasis query URL dengan fisika Liquid Glass iOS 26
 * (`useLiquidScrub`): mendukung klik maupun geser jari/kursor melintasi
 * kategori di `/galeri` dan `/blog`.
 */
export function FilterChips({
  basePath,
  paramName,
  options,
  activeValue,
  preserveQuery = {},
  allLabel = "Semua Kategori",
  label = "Filter kategori",
}: {
  basePath: string;
  paramName: string;
  options: readonly string[];
  activeValue?: string;
  preserveQuery?: Record<string, string | undefined>;
  allLabel?: string;
  label?: string;
}) {
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement>(null);

  const entries = useMemo(() => {
    const mergedOptions =
      activeValue &&
      !options.some(
        (item) => item.toLocaleLowerCase() === activeValue.toLocaleLowerCase(),
      )
        ? [activeValue, ...options]
        : options;

    if (mergedOptions.length === 0) return [];

    return [
      {
        key: "__all__",
        label: allLabel,
        href: buildQueryHref(basePath, {
          ...preserveQuery,
          [paramName]: undefined,
        }),
        active: !activeValue,
      },
      ...mergedOptions.map((option) => {
        const isActive =
          activeValue?.toLocaleLowerCase() === option.toLocaleLowerCase();
        return {
          key: option,
          label: option,
          href: buildQueryHref(basePath, {
            ...preserveQuery,
            [paramName]: isActive ? undefined : option,
          }),
          active: isActive,
        };
      }),
    ];
  }, [activeValue, allLabel, basePath, options, paramName, preserveQuery]);

  const activeIndex = Math.max(
    0,
    entries.findIndex((entry) => entry.active),
  );

  const handleCommit = useCallback(
    (index: number) => {
      const target = entries[index];
      if (!target) return;
      router.push(target.href as Route);
    },
    [entries, router],
  );

  const scrub = useLiquidScrub(trackRef, {
    activeIndex,
    itemSelector: "[data-filter-index]",
    onCommit: handleCommit,
    disabled: entries.length < 2,
    measureKey: `${entries.length}:${activeValue ?? ""}`,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  if (entries.length === 0) return null;

  return (
    <nav
      aria-label={label}
      className="no-scrollbar -mx-1 -my-1.5 overflow-x-auto px-1 py-2.5"
    >
      <m.div
        ref={trackRef}
        data-liquid-interactive
        data-scrubbing={scrub.dragging || undefined}
        data-lifted={scrub.lifted || undefined}
        {...scrub.handlers}
        style={{
          x: scrub.containerMotion.x,
          y: scrub.containerMotion.y,
          scaleX: scrub.containerMotion.scaleX,
          scaleY: scrub.containerMotion.scaleY,
          transformOrigin: scrub.containerOrigin,
        }}
        className="liquid-pill-track relative inline-flex w-max touch-pan-y select-none items-center gap-0.5 overflow-visible rounded-full p-0.5"
      >
        {scrub.ready && (
          <m.span
            aria-hidden="true"
            data-dragging={scrub.dragging ? "true" : "false"}
            data-lifted={scrub.lifted ? "true" : "false"}
            className={cn(
              "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
              scrub.lifted ? "z-20" : "z-0",
            )}
            style={{
              x: scrub.motionValues.x,
              y: scrub.motionValues.y,
              width: scrub.motionValues.width,
              height: scrub.motionValues.height,
              scaleX: scrub.motionValues.scaleX,
              scaleY: scrub.motionValues.scaleY,
            }}
          />
        )}

        {entries.map((entry, idx) => {
          const highlighted = !scrub.lifted && scrub.previewIndex === idx;
          return (
            <MotionLink
              key={entry.key}
              href={entry.href}
              prefetch={false}
              draggable={false}
              data-filter-index={idx}
              aria-current={entry.active ? "true" : undefined}
              className={cn(
                "motion-pressable relative z-10 inline-flex min-h-8.5 shrink-0 touch-pan-y select-none items-center rounded-full px-3.5 py-1 text-xs font-semibold transition-colors",
                highlighted
                  ? "text-foreground"
                  : "text-muted hover:text-foreground",
              )}
            >
              <span className="relative z-10">{entry.label}</span>
            </MotionLink>
          );
        })}

        {scrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 inline-flex items-center gap-0.5 p-0.5 transition-opacity duration-150",
              scrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            {entries.map((entry) => (
              <span
                key={`filter-loupe-${entry.key}`}
                className="inline-flex min-h-8.5 shrink-0 items-center rounded-full px-3.5 py-1 text-xs font-semibold text-foreground"
              >
                <span className="inline-block origin-center scale-[1.08]">
                  {entry.label}
                </span>
              </span>
            ))}
          </m.div>
        )}
      </m.div>
    </nav>
  );
}
