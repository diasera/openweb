"use client";

import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import * as m from "motion/react-m";
import { SPRING_LIQUID_LIFT } from "@/components/motion/springs";
import { cn } from "@/lib/utils/cn";

/**
 * Menghitung nilai slider terkuantisasi dari posisi X pointer terhadap rect track.
 * Fungsi murni untuk menjamin presisi seragam di PhotoEditor & Music Player.
 */
export function computeSliderValue(
  clientX: number,
  rectLeft: number,
  rectWidth: number,
  min: number,
  max: number,
  step = 1,
): number {
  if (rectWidth <= 0 || max <= min) return min;
  const ratio = Math.max(0, Math.min(1, (clientX - rectLeft) / rectWidth));
  const raw = min + ratio * (max - min);
  const snapped = Math.round((raw - min) / step) * step + min;
  const clamped = Math.max(min, Math.min(max, snapped));
  // Hindari artefak floating-point pada step desimal (mis. 0.01)
  const decimals = String(step).includes(".")
    ? String(step).split(".")[1]!.length
    : 0;
  return decimals > 0 ? Number(clamped.toFixed(decimals)) : Math.round(clamped);
}

/**
 * Slider Liquid Glass terpusat (Pola Sarang Laba-Laba):
 * - Jalur kaca cekung + pengisi glossy + knop tetesan kaca yang membesar &
 *   memanjang elastis saat digeser, disertai pil nilai mengambang (loupe)
 *   di atas jempol serta dukungan penuh keyboard (ARIA slider).
 * - Dipakai oleh `PhotoEditorControls`, `MusicIslandView`, dan `MusicManager`.
 */
export function LiquidSlider({
  value,
  min,
  max,
  step = 1,
  defaultValue,
  onStart,
  onChange,
  onCommit,
  label,
  displayValue,
  tone = "glass",
  compact = false,
  showLivePill = true,
  disabled = false,
  className,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  defaultValue?: number;
  onStart?: () => void;
  onChange: (next: number) => void;
  onCommit?: (next: number) => void;
  label: string;
  displayValue?: string;
  tone?: "glass" | "dark";
  compact?: boolean;
  showLivePill?: boolean;
  disabled?: boolean;
  className?: string;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const trackRectRef = useRef<DOMRect | null>(null);
  const draggingRef = useRef<number | null>(null);
  const latestRef = useRef(value);
  const [dragging, setDragging] = useState(false);

  const clamped = Math.max(min, Math.min(max, value));
  const percent = max > min ? ((clamped - min) / (max - min)) * 100 : 0;
  const isDark = tone === "dark";

  const updateFromClientX = useCallback(
    (clientX: number, rect?: DOMRect | null) => {
      const resolved = rect ?? trackRectRef.current ?? trackRef.current?.getBoundingClientRect();
      if (!resolved) return clamped;
      const next = computeSliderValue(clientX, resolved.left, resolved.width, min, max, step);
      latestRef.current = next;
      if (next !== clamped) onChange(next);
      return next;
    },
    [clamped, max, min, onChange, step],
  );

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (disabled || event.button > 0) return;
    event.stopPropagation();
    draggingRef.current = event.pointerId;
    const rect = trackRef.current?.getBoundingClientRect() ?? null;
    trackRectRef.current = rect;
    setDragging(true);
    onStart?.();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Aman diabaikan
    }
    updateFromClientX(event.clientX, rect);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (draggingRef.current !== event.pointerId) return;
    event.stopPropagation();
    updateFromClientX(event.clientX);
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    if (draggingRef.current !== event.pointerId) return;
    draggingRef.current = null;
    trackRectRef.current = null;
    setDragging(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Aman diabaikan
    }
    onCommit?.(latestRef.current);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (disabled) return;
    const coarse = step * 5;
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowUp") next = clamped + step;
    else if (event.key === "ArrowLeft" || event.key === "ArrowDown") next = clamped - step;
    else if (event.key === "PageUp") next = clamped + coarse;
    else if (event.key === "PageDown") next = clamped - coarse;
    else if (event.key === "Home") next = min;
    else if (event.key === "End") next = max;
    if (next === null) return;
    event.preventDefault();
    const bounded = Math.max(min, Math.min(max, Number(next.toFixed(4))));
    latestRef.current = bounded;
    onStart?.();
    onChange(bounded);
    onCommit?.(bounded);
  }

  return (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={disabled ? -1 : 0}
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={clamped}
      aria-valuetext={displayValue}
      aria-disabled={disabled || undefined}
      data-liquid-slider
      data-dragging={dragging ? "true" : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onDoubleClick={() => {
        if (disabled || defaultValue === undefined) return;
        onStart?.();
        onChange(defaultValue);
        onCommit?.(defaultValue);
      }}
      onKeyDown={onKeyDown}
      className={cn(
        "group relative flex w-full cursor-pointer touch-none select-none items-center rounded-full outline-hidden focus-visible:ring-2 focus-visible:ring-primary-readable",
        compact ? "h-6" : "h-9",
        disabled && "pointer-events-none opacity-45",
        className,
      )}
    >
      {/* Jalur kaca cekung */}
      <div
        className={cn(
          "relative w-full overflow-hidden rounded-full transition-[height] duration-150",
          compact ? (dragging ? "h-2" : "h-1.5") : dragging ? "h-2.5" : "h-2",
          isDark
            ? "border border-white/15 bg-white/14 shadow-[inset_0_1px_2px_rgb(0_0_0/0.45)]"
            : "liquid-pill-track",
        )}
      >
        <div
          className={cn(
            "gloss h-full rounded-full",
            isDark ? "bg-white" : "bg-primary",
          )}
          style={{ width: `${percent}%` }}
        />
      </div>

      {/* Tetesan kaca knop (mengembang elastis saat ditarik) */}
      <m.span
        aria-hidden="true"
        animate={{
          scaleX: dragging ? 1.32 : 1,
          scaleY: dragging ? 1.18 : 1,
        }}
        transition={SPRING_LIQUID_LIFT}
        style={{ left: `${percent}%` }}
        className={cn(
          "pointer-events-none absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border",
          compact ? "size-3.5" : "size-5",
          dragging
            ? "border-white/90 bg-linear-to-br from-white/22 via-white/4 to-white/12 shadow-[inset_0_1.5px_1px_#fff,0_6px_18px_-4px_rgb(0_0_0/0.28)] backdrop-blur-md"
            : isDark
              ? "border-white/90 bg-linear-to-br from-white/85 via-white/65 to-white/80 shadow-[0_2px_10px_rgb(0_0_0/0.48),inset_0_1px_0_#fff]"
              : "liquid-pill-thumb",
        )}
      />

      {/* Pil nilai loupe mengambang saat jempol menggeser */}
      {showLivePill && dragging && (
        <span
          aria-hidden="true"
          style={{ left: `${Math.max(10, Math.min(90, percent))}%` }}
          className={cn(
            "pointer-events-none absolute -top-7 -translate-x-1/2 rounded-full px-2 py-0.5 text-caption2 font-semibold tabular-nums shadow-md",
            isDark
              ? "media-badge text-white"
              : "sheet-panel text-foreground",
          )}
        >
          {displayValue ?? String(clamped)}
        </span>
      )}
    </div>
  );
}
