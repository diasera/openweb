"use client";

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils/cn";

/** Jarak maksimum geser knop di dalam track 50px (w-12.5) dengan padding 2px & knop 24px. */
const MAX_TRAVEL_PX = 20;

/**
 * Toggle Apple iOS 26 Liquid Glass:
 * - Mendukung tap maupun geser jari/kursor kontinu (0..20px mengikuti jempol).
 * - Border 1px konsisten pada keadaan aktif maupun non-aktif (bebas lompatan 1px).
 * - Saat ditekan/ditarik, knop mengembang keluar batas jalur (*pop-out glass bulb*)
 *   dan memanjang elastis mengikuti tarikan.
 */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  const [stretching, setStretching] = useState(false);
  const [dragOffsetPx, setDragOffsetPx] = useState<number | null>(null);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    baseOffset: number;
    moved: boolean;
    lastOffset: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button > 0) return;
    const baseOffset = checked ? MAX_TRAVEL_PX : 0;
    setStretching(true);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      baseOffset,
      moved: false,
      lastOffset: baseOffset,
    };
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // Abaikan jika browser tidak mendukung capture
    }
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const state = dragRef.current;
    if (!state || state.pointerId !== event.pointerId) return;
    const dx = event.clientX - state.startX;
    if (!state.moved && Math.abs(dx) < 4) return;
    state.moved = true;
    const nextOffset = Math.max(0, Math.min(MAX_TRAVEL_PX, state.baseOffset + dx));
    state.lastOffset = nextOffset;
    setDragOffsetPx(nextOffset);
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>, commit: boolean) {
    const state = dragRef.current;
    dragRef.current = null;
    setStretching(false);
    setDragOffsetPx(null);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Aman diabaikan
    }
    if (state?.moved) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 120);
      if (commit) {
        const nextChecked = state.lastOffset >= MAX_TRAVEL_PX * 0.5;
        if (nextChecked !== checked) onChange(nextChecked);
      }
    }
  }

  const visualChecked =
    dragOffsetPx !== null ? dragOffsetPx >= MAX_TRAVEL_PX * 0.5 : checked;

  return (
    <button
      type="button"
      role="switch"
      aria-label={label}
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (suppressClickRef.current) return;
        onChange(!checked);
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(event) => handlePointerEnd(event, true)}
      onPointerCancel={(event) => handlePointerEnd(event, false)}
      data-checked={visualChecked}
      data-stretching={stretching ? "true" : undefined}
      className={cn(
        "ios-switch relative h-7.5 w-12.5 shrink-0 touch-none overflow-visible rounded-full disabled:opacity-50",
        visualChecked
          ? "gloss border border-white/25 bg-primary shadow-[inset_0_1px_2px_rgb(0_0_0/0.22),0_2px_10px_-3px_rgb(var(--primary)/0.45)]"
          : "liquid-pill-track",
      )}
    >
      <span
        style={
          dragOffsetPx !== null
            ? {
                transform: `translate3d(${dragOffsetPx.toFixed(1)}px, 0, 0) scale3d(1.24, 1.12, 1)`,
                transition: "none",
              }
            : undefined
        }
        className={cn(
          "ios-switch-thumb absolute left-0.5 top-0.5 h-6 w-6 rounded-full border border-white/95 bg-linear-to-b from-white to-white/90 shadow-[0_2px_8px_rgb(0_0_0/0.24),inset_0_1.5px_0_white]",
          stretching && "ios-switch-thumb-glass",
        )}
      />
    </button>
  );
}
