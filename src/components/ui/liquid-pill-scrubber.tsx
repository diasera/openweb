"use client";

import { useCallback, useRef, type KeyboardEvent, type ReactNode } from "react";
import * as m from "motion/react-m";
import { useLiquidScrub } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

export interface LiquidPillOption<T extends string = string> {
  value: T;
  label: ReactNode;
  ariaLabel?: string;
  icon?: ReactNode;
  disabled?: boolean;
}

/**
 * Komponen pemilih pil Liquid Glass tunggal (Pola Sarang Laba-Laba):
 * menyatukan mesin `useLiquidScrub` (tetesan pop-out, lensa pembesar
 * `loupeClipPath` lintas-browser, geser jari/kursor, cubitan elastis di tepi
 * maupun saat ditarik, serta navigasi keyboard penuh) untuk seluruh pemilih
 * kategori (`/buat`, Editor Media/Blog Admin), sakelar mode (`/anggota`,
 * Pratinjau Hero Admin, `PhotoEditor`), dan sortir komentar/pesan.
 */
export function LiquidPillScrubber<T extends string>({
  options,
  value,
  onChange,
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
  onChange: (next: T) => void;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  role?: "radiogroup" | "tablist" | "group";
  /** "glass" = kaca adaptif Terang/Gelap; "dark" = kaca gelap untuk kanvas gelap (PhotoEditor / Kilas Balik). */
  tone?: "glass" | "dark";
  size?: "xs" | "sm" | "md";
  /** "inline" = lebar sesuai isi; "equal" = tiap kolom sama lebar (grid). */
  layout?: "inline" | "equal";
  /** Bungkus dengan scroll horizontal mulus bila opsi banyak (mis. daftar kategori). */
  scrollable?: boolean;
  disabled?: boolean;
  className?: string;
  trackClassName?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((opt) => opt.value === value),
  );

  const handleCommit = useCallback(
    (index: number) => {
      const target = options[index];
      if (!target || target.disabled) return;
      onChange(target.value);
    },
    [onChange, options],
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

  function selectByIndex(nextIdx: number) {
    if (options.length === 0) return;
    const wrapped = ((nextIdx % options.length) + options.length) % options.length;
    const target = options[wrapped];
    if (!target || target.disabled) return;
    onChange(target.value);
    itemRefs.current[wrapped]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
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

  const itemRole =
    role === "radiogroup" ? "radio" : role === "tablist" ? "tab" : undefined;

  const sizeClass =
    size === "xs"
      ? "min-h-7.5 px-2.5 py-1 text-caption2 gap-1"
      : size === "sm"
        ? "min-h-8.5 px-3 py-1 text-caption1 gap-1.5"
        : "min-h-9.5 px-3.5 py-1.5 text-sm gap-1.5";

  const isDark = tone === "dark";

  const track = (
    <m.div
      ref={trackRef}
      role={role}
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledBy}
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
        "relative touch-pan-y select-none overflow-visible rounded-full p-1",
        layout === "equal"
          ? "grid w-full auto-cols-fr grid-flow-col"
          : "inline-flex w-max items-center gap-0.5",
        isDark
          ? "border border-white/22 bg-white/10 shadow-[inset_0_1.5px_3px_rgb(0_0_0/0.35)] backdrop-blur-md"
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
              ? "border border-white/95 bg-white shadow-[0_6px_18px_-4px_rgb(0_0_0/0.45),inset_0_1px_0_#fff]"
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

      {options.map((opt, idx) => {
        const selected = opt.value === value;
        const highlighted = !scrub.lifted && scrub.previewIndex === idx;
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
            onClick={() => onChange(opt.value)}
            onKeyDown={itemRole ? (event) => handleKeyDown(idx, event) : undefined}
            className={cn(
              "motion-pressable relative z-10 inline-flex shrink-0 touch-pan-y select-none items-center justify-center rounded-full font-semibold transition-colors disabled:opacity-45",
              sizeClass,
              isDark
                ? highlighted
                  ? "text-[#0a0a0c]"
                  : "text-white/78 hover:text-white"
                : highlighted
                  ? "text-foreground"
                  : "text-muted hover:text-foreground",
            )}
          >
            {opt.icon && <span className="relative z-10 shrink-0">{opt.icon}</span>}
            <span className="relative z-10 whitespace-nowrap">{opt.label}</span>
          </button>
        );
      })}

      {/* Lapisan lensa pembesar lintas-browser (120Hz GPU clip-path) */}
      {scrub.ready && (
        <m.div
          aria-hidden="true"
          style={{ clipPath: scrub.loupeClipPath }}
          className={cn(
            "pointer-events-none absolute inset-0 z-30 p-1 transition-opacity duration-150",
            layout === "equal"
              ? "grid auto-cols-fr grid-flow-col"
              : "inline-flex items-center gap-0.5",
            scrub.lifted ? "opacity-100" : "opacity-0",
          )}
        >
          {options.map((opt) => (
            <span
              key={`lp-loupe-${opt.value}`}
              className={cn(
                "inline-flex shrink-0 items-center justify-center rounded-full font-semibold",
                sizeClass,
                isDark ? "text-[#0a0a0c]" : "text-foreground",
              )}
            >
              <span className="inline-flex origin-center scale-[1.08] items-center gap-1.5 whitespace-nowrap">
                {opt.icon && <span className="shrink-0">{opt.icon}</span>}
                <span>{opt.label}</span>
              </span>
            </span>
          ))}
        </m.div>
      )}
    </m.div>
  );

  if (!scrollable) {
    return <div className={cn("inline-flex max-w-full", className)}>{track}</div>;
  }

  return (
    <div className={cn("no-scrollbar -mx-1 -my-1.5 max-w-full overflow-x-auto px-1 py-2.5", className)}>
      {track}
    </div>
  );
}
