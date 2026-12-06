"use client";

import { useRef, useState, type PointerEvent } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Toggle Apple iOS 26 Liquid Glass:
 * - Mendukung tap maupun geser jari/kursor kiri-kanan.
 * - Saat ditekan/ditarik, knop mengembang keluar batas jalur (*pop-out glass bulb*)
 *   dan berubah menjadi kristal bening transparan yang membiaskan warna jalur di
 *   baliknya, sementara jalur ikut memampat tipis menjaga volume.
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
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    dragged: boolean;
  } | null>(null);
  const suppressClickRef = useRef(false);

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled || event.button > 0) return;
    setStretching(true);
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      dragged: false,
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
    if (Math.abs(dx) < 10) return;
    state.dragged = true;
    const next = dx > 0;
    if (next !== checked) {
      onChange(next);
    }
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>) {
    const state = dragRef.current;
    dragRef.current = null;
    setStretching(false);
    try {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Aman diabaikan
    }
    if (state?.dragged) {
      suppressClickRef.current = true;
      window.setTimeout(() => {
        suppressClickRef.current = false;
      }, 100);
    }
  }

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
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      data-checked={checked}
      data-stretching={stretching ? "true" : undefined}
      className={cn(
        "ios-switch relative h-7.5 w-12.5 shrink-0 touch-none overflow-visible rounded-full disabled:opacity-50",
        checked
          ? "bg-primary shadow-[inset_0_1px_2px_rgb(0_0_0/0.22),0_2px_10px_-3px_rgb(var(--primary)/0.45)]"
          : "liquid-pill-track",
      )}
    >
      <span
        className={cn(
          "ios-switch-thumb absolute left-0.5 top-0.5 h-6 w-6 rounded-full border border-white/95 bg-linear-to-b from-white to-white/90 shadow-[0_2px_8px_rgb(0_0_0/0.24),inset_0_1.5px_0_white]",
          stretching && "ios-switch-thumb-glass",
        )}
      />
    </button>
  );
}
