"use client";

import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { MotionLink, useLiquidScrub } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import { centerInScroller } from "@/lib/utils/dom";

export interface LiquidPillOption<T extends string = string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  icon?: ReactNode;
  badge?: ReactNode;
  badgeAlert?: boolean;
  /** Jika diisi, tiap pil dirender sebagai `<MotionLink>` (untuk tab URL, filter, & pagination). */
  href?: string;
  scroll?: boolean;
  prefetch?: boolean;
  disabled?: boolean;
}

/**
 * Komponen pemilih pil Liquid Glass tunggal (Pola Sarang Laba-Laba):
 * menyatukan mesin `useLiquidScrub` (tetesan pop-out, lensa pembesar
 * `loupeClipPath` lintas-browser, geser jari/kursor, cubitan elastis 2D,
 * auto-scroll halus di tepi, serta navigasi keyboard) untuk:
 * - Pemilih berbasis state (`Segmented`, `Kategori` /buat, `MemberBrowser`,
 *   `PhotoEditor`, `PinComments`, `MessageFeed`, `Wrapped`, `Anatomy`)
 * - Pemilih berbasis rute URL (`FilterChips`, `AdminTabs`, `Pagination`, pencarian cepat)
 */
export function LiquidPillScrubber<T extends string>({
  options,
  value,
  onChange,
  onPreviewChange,
  onOptionClick,
  ariaLabel,
  ariaLabelledBy,
  role = "radiogroup",
  tone = "glass",
  size = "md",
  layout = "inline",
  scrollable = false,
  disabled = false,
  className,
  trackClassName,
}: {
  options: readonly LiquidPillOption<T>[];
  value: T;
  onChange?: (next: T) => void;
  /** Dipanggil waktu nyata saat jari/kursor menyapu pil lain sebelum dilepas (mis. Anatomy SVG live highlight). */
  onPreviewChange?: (preview: T) => void;
  /** Opsional untuk guard klik tautan (mis. konfirmasi perubahan belum disimpan di AdminTabs). */
  onOptionClick?: (
    option: LiquidPillOption<T>,
    event: MouseEvent<HTMLAnchorElement>,
  ) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  role?: "radiogroup" | "tablist" | "group" | "navigation";
  /** "glass" = kaca adaptif Terang/Gelap; "dark" = kaca gelap untuk kanvas gelap (PhotoEditor / Kilas Balik). */
  tone?: "glass" | "dark";
  size?: "xs" | "sm" | "compact" | "md";
  /** "inline" = lebar sesuai isi; "equal" = tiap kolom sama lebar (grid). */
  layout?: "inline" | "equal";
  /** Bungkus dengan scroll horizontal mulus + buffer vertikal anti-clipping. */
  scrollable?: boolean;
  disabled?: boolean;
  className?: string;
  trackClassName?: string;
}) {
  const router = useRouter();
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  );

  // Pilihan aktif selalu terlihat di relnya, juga saat halaman dibuka langsung ke sana.
  const opened = useRef(false);
  useEffect(() => {
    const item = itemRefs.current[activeIndex];
    const rail = item?.closest<HTMLElement>("[data-scrub-scroll]");
    if (item && rail) centerInScroller(rail, item, { smooth: opened.current });
    opened.current = true;
  }, [activeIndex]);

  const handleCommit = useCallback(
    (index: number) => {
      const target = options[index];
      if (!target || target.disabled) return;
      if (target.href) {
        if (onOptionClick && itemRefs.current[index]) {
          itemRefs.current[index]?.click();
          return;
        }
        router.push(target.href as Route, {
          scroll: target.scroll ?? true,
        });
        return;
      }
      onChange?.(target.value);
    },
    [onChange, onOptionClick, options, router],
  );

  const scrub = useLiquidScrub(trackRef, {
    activeIndex,
    itemSelector: "[data-liquid-pill-index]",
    onCommit: handleCommit,
    disabled: disabled || options.length < 2,
    measureKey: `${options.length}:${size}:${layout}`,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: size === "xs" ? 1.14 : 1.18,
  });

  const previewValue = options[scrub.previewIndex]?.value;
  useEffect(() => {
    if (onPreviewChange && previewValue !== undefined) {
      onPreviewChange(previewValue);
    }
  }, [onPreviewChange, previewValue]);

  function selectByIndex(nextIdx: number) {
    if (options.length === 0) return;
    const wrapped = ((nextIdx % options.length) + options.length) % options.length;
    const target = options[wrapped];
    if (!target || target.disabled) return;
    if (target.href) {
      if (onOptionClick && itemRefs.current[wrapped]) {
        itemRefs.current[wrapped]?.click();
      } else {
        router.push(target.href as Route, { scroll: target.scroll ?? true });
      }
    } else {
      onChange?.(target.value);
    }
    itemRefs.current[wrapped]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      selectByIndex(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      selectByIndex(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectByIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectByIndex(options.length - 1);
    }
  }

  const isNav = role === "navigation";
  const itemRole =
    role === "radiogroup" ? "radio" : role === "tablist" ? "tab" : undefined;

  const sizeClass = {
    xs: "min-h-7.5 px-2.5 py-1 text-caption2 gap-1",
    sm: "min-h-8.5 px-2.5 sm:px-3 py-1 text-caption1 gap-1.5",
    compact: "min-h-8.5 min-w-11 px-1.5 sm:px-3 py-1 text-caption1 gap-1.5",
    md: "min-h-9.5 px-3.5 py-1.5 text-sm gap-1.5",
  }[size];

  // Lensa dan tombol harus memakai lebar serta jarak kolom yang sama.
  const slotLayout = layout === "equal"
    ? "grid w-full auto-cols-fr grid-flow-col"
    : cn("inline-flex items-center", size === "compact" ? "sm:gap-0.5" : "gap-0.5");
  const isDark = tone === "dark";

  const renderBadge = (opt: LiquidPillOption<T>, highlighted: boolean) =>
    opt.badge !== undefined ? (
      <span
        className={cn(
          "min-w-5 rounded-full px-1.5 text-center text-caption2 font-semibold tabular-nums",
          opt.badgeAlert
            ? "bg-tone-orange text-white"
            : highlighted
              ? isDark
                ? "bg-white/22 text-white"
                : "bg-primary/14 text-primary-readable"
              : isDark
                ? "bg-white/12 text-white/85"
                : "glass-pill-subtle border-0 shadow-none",
        )}
      >
        {opt.badge}
      </span>
    ) : null;

  const track = (
    <m.div
      ref={trackRef}
      role={isNav ? undefined : role}
      aria-label={isNav ? undefined : ariaLabel}
      aria-labelledby={isNav ? undefined : ariaLabelledBy}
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
      className={cn(
        "relative touch-pan-y select-none overflow-visible rounded-full",
        layout === "equal" ? "w-full" : "inline-flex w-max",
        isDark
          ? "border border-white/22 bg-white/8 shadow-[inset_0_1.5px_3px_rgb(0_0_0/0.4)]"
          : "liquid-pill-track",
        trackClassName,
      )}
    >
      {scrub.ready && (
        <m.span
          aria-hidden="true"
          data-dragging={scrub.dragging ? "true" : "false"}
          data-lifted={scrub.lifted ? "true" : "false"}
          className={cn(
            "pointer-events-none absolute left-0 top-0 rounded-full",
            isDark
              ? "border border-white/65 bg-linear-to-br from-white/30 via-white/10 to-white/20 shadow-[inset_0_1.5px_0_rgb(255_255_255/0.75),0_6px_18px_-4px_rgb(0_0_0/0.5)]"
              : "liquid-pill-thumb",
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

      <m.div
        style={{ clipPath: scrub.baseCutoutClipPath }}
        className={cn("z-10 p-1", slotLayout)}
      >
        {options.map((opt, idx) => {
          const selected = opt.value === value;
          const highlighted = !scrub.lifted && scrub.previewIndex === idx;
          const itemClass = cn(
            "motion-pressable relative z-10 inline-flex shrink-0 touch-pan-y select-none items-center justify-center rounded-full font-semibold transition-colors disabled:opacity-45",
            sizeClass,
            size === "compact" && "before:absolute before:inset-x-0 before:-inset-y-[5px]",
            isDark
              ? highlighted
                ? "text-white"
                : "text-white/75 hover:text-white"
              : highlighted
                ? "text-foreground"
                : "text-muted hover:text-foreground",
          );

          if (opt.href) {
            return (
              <MotionLink
                key={opt.value}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                href={opt.href}
                scroll={opt.scroll}
                prefetch={opt.prefetch ?? false}
                draggable={false}
                aria-label={opt.ariaLabel}
                aria-current={selected ? (isNav ? "page" : "true") : undefined}
                data-liquid-pill-index={idx}
                onClick={
                  onOptionClick ? (event) => onOptionClick(opt, event) : undefined
                }
                onKeyDown={(event) => handleKeyDown(idx, event)}
                className={itemClass}
              >
                {opt.icon && <span className="relative z-10 shrink-0">{opt.icon}</span>}
                <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
                {renderBadge(opt, highlighted)}
              </MotionLink>
            );
          }

          return (
            <button
              key={opt.value}
              ref={(el) => {
                itemRefs.current[idx] = el;
              }}
              type="button"
              role={itemRole}
              aria-label={opt.ariaLabel}
              aria-checked={itemRole === "radio" ? selected : undefined}
              aria-selected={itemRole === "tab" ? selected : undefined}
              aria-pressed={itemRole === undefined ? selected : undefined}
              tabIndex={itemRole ? (selected ? 0 : -1) : undefined}
              disabled={disabled || opt.disabled}
              data-liquid-pill-index={idx}
              onClick={() => onChange?.(opt.value)}
              onKeyDown={itemRole ? (event) => handleKeyDown(idx, event) : undefined}
              className={itemClass}
            >
              {opt.icon && <span className="relative z-10 shrink-0">{opt.icon}</span>}
              <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
              {renderBadge(opt, highlighted)}
            </button>
          );
        })}
      </m.div>

      {/* Salinan isi hanya diperlukan selama lensa terangkat. */}
      {scrub.lifted && (
        <m.div
          aria-hidden="true"
          style={{ clipPath: scrub.loupeClipPath }}
          className={cn("pointer-events-none absolute inset-0 z-30 p-1", slotLayout)}
        >
          {options.map((opt) => (
            <span
              key={`lp-loupe-${opt.value}`}
              className={cn(
                "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
                sizeClass,
                isDark ? "text-white" : "text-foreground",
              )}
            >
              <span
                className={cn(
                  "inline-flex origin-center scale-[1.08] items-center whitespace-nowrap",
                  size === "xs" ? "gap-1" : "gap-1.5",
                )}
              >
                {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                <span>{opt.label}</span>
                {renderBadge(opt, true)}
              </span>
            </span>
          ))}
        </m.div>
      )}
    </m.div>
  );

  if (isNav) {
    return (
      <nav
        data-scrub-scroll={scrollable || undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          scrollable
            ? "no-scrollbar -mx-1 -my-3 max-w-full overflow-x-auto px-1 py-3"
            : "inline-flex max-w-full",
          className,
        )}
      >
        {scrollable ? <div className="inline-flex pr-3">{track}</div> : track}
      </nav>
    );
  }

  if (!scrollable) {
    return <div className={cn("inline-flex max-w-full", className)}>{track}</div>;
  }

  return (
    <div
      data-scrub-scroll
      className={cn("no-scrollbar -mx-1 -my-3 max-w-full overflow-x-auto px-1 py-3", className)}
    >
      <div className={cn("inline-flex", size !== "compact" && "pr-3")}>{track}</div>
    </div>
  );
}
