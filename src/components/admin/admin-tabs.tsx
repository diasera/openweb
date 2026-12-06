"use client";

import { useCallback, useRef, type MouseEvent } from "react";
import type { Route } from "next";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { useLiquidScrub } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

export interface AdminTabItem {
  label: string;
  value: string;
  count?: number;
  /** Butuh perhatian (mis. kiriman menunggu): lencana jumlah berwarna jingga. */
  alert?: boolean;
}

/**
 * Tab filter berbasis URL (?status=…) untuk seluruh daftar & pengaturan Admin:
 * memakai mesin fisika `useLiquidScrub` iOS 26 Presisi (tetesan pop-out, lensa
 * pembesar, geser jari/kursor antar tab, & cubitan elastis di tepi) sekaligus
 * menghormati guard `onSelect` (perubahan belum disimpan di Pengaturan).
 */
export function AdminTabs({
  basePath,
  param = "status",
  active,
  items,
  label = "Filter",
  onSelect,
}: {
  basePath: string;
  param?: string;
  active: string;
  items: readonly AdminTabItem[];
  label?: string;
  onSelect?: (value: string, href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement>(null);
  const linkRefs = useRef<Array<HTMLAnchorElement | null>>([]);
  const activeIndex = Math.max(
    0,
    items.findIndex((item) => item.value === active),
  );

  const handleCommit = useCallback(
    (index: number) => {
      const target = items[index];
      if (!target) return;
      if (onSelect && linkRefs.current[index]) {
        linkRefs.current[index]?.click();
        return;
      }
      const href = `${basePath}?${param}=${encodeURIComponent(target.value)}`;
      router.push(href as Route, { scroll: false });
    },
    [basePath, items, onSelect, param, router],
  );

  const scrub = useLiquidScrub(trackRef, {
    activeIndex,
    itemSelector: "[data-admin-tab]",
    onCommit: handleCommit,
    measureKey: `${items.length}:${active}`,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  return (
    <nav aria-label={label} className="no-scrollbar -mx-4 -my-1.5 overflow-x-auto px-4 py-2.5 lg:mx-0 lg:px-0">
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
        className="liquid-pill-track relative inline-flex min-w-max touch-pan-y select-none gap-1 overflow-visible rounded-full p-1"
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

        {items.map((item, idx) => {
          const isActive = item.value === active;
          const highlighted = !scrub.lifted && scrub.previewIndex === idx;
          const href = `${basePath}?${param}=${encodeURIComponent(item.value)}`;
          return (
            <Link
              key={item.value}
              ref={(el) => {
                linkRefs.current[idx] = el;
              }}
              href={href as Route}
              scroll={false}
              draggable={false}
              data-admin-tab={idx}
              onClick={onSelect ? (event) => onSelect(item.value, href, event) : undefined}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                "motion-pressable relative z-10 min-h-9 touch-pan-y select-none rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors",
                highlighted ? "text-foreground" : "text-foreground/78 hover:text-foreground",
              )}
            >
              <span className="relative flex items-center gap-1.5">
                {item.label}
                {item.count !== undefined && (
                  <span
                    className={cn(
                      "min-w-5 rounded-full px-1.5 text-center text-caption2 font-semibold tabular-nums",
                      item.alert
                        ? "bg-tone-orange text-white"
                        : highlighted
                          ? "bg-primary/14 text-primary-readable"
                          : "glass-pill-subtle border-0 shadow-none",
                    )}
                  >
                    {item.count}
                  </span>
                )}
              </span>
            </Link>
          );
        })}

        {scrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 inline-flex gap-1 p-1 transition-opacity duration-150",
              scrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            {items.map((item) => (
              <span
                key={`admin-loupe-${item.value}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-semibold text-foreground"
              >
                <span className="inline-flex origin-center scale-[1.08] items-center gap-1.5">
                  <span>{item.label}</span>
                  {item.count !== undefined && (
                    <span
                      className={cn(
                        "min-w-5 rounded-full px-1.5 text-center text-caption2 font-semibold tabular-nums",
                        item.alert
                          ? "bg-tone-orange text-white"
                          : "bg-primary/14 text-primary-readable",
                      )}
                    >
                      {item.count}
                    </span>
                  )}
                </span>
              </span>
            ))}
          </m.div>
        )}
      </m.div>
    </nav>
  );
}
