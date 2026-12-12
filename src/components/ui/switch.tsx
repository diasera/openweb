"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { triggerHaptic } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

/**
 * Toggle Optical Crystal Liquid Glass terpusat tanpa dependensi eksternal (Pola Sarang Laba-Laba):
 * - Mendukung klik, keyboard (Space/Enter), serta geser jari/kursor horizontal kontinu
 *   (tarik ke kanan = aktif, tarik ke kiri = nonaktif) dengan knop lensa kristal elastis.
 * - Target sentuh memenuhi 44px via area hit terluar tanpa mengganggu tinggi visual 30px.
 */
export function Switch({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    moved: boolean;
    preview: boolean;
  } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [previewChecked, setPreviewChecked] = useState<boolean | null>(null);

  const visualChecked = previewChecked ?? checked;

  function commit(next: boolean) {
    if (disabled || next === checked) return;
    triggerHaptic("tick");
    onChange(next);
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      moved: false,
      preview: checked,
    };
    setDragging(true);
    setPreviewChecked(checked);
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    if (Math.abs(dx) >= 4) {
      drag.moved = true;
    }
    if (!drag.moved) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const ratio = (event.clientX - rect.left) / Math.max(1, rect.width);
    const next = ratio >= 0.5;
    if (next !== drag.preview) {
      drag.preview = next;
      setPreviewChecked(next);
      triggerHaptic("tick");
    }
  }

  function handlePointerEnd(event: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    setDragging(false);
    setPreviewChecked(null);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (cancelled) return;
    if (drag.moved) {
      commit(drag.preview);
    } else {
      commit(!checked);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      commit(!checked);
    } else if (event.key === "ArrowRight") {
      event.preventDefault();
      commit(true);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      commit(false);
    }
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      data-liquid-switch
      data-checked={visualChecked ? "true" : "false"}
      data-dragging={dragging ? "true" : undefined}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={(e) => handlePointerEnd(e, false)}
      onPointerCancel={(e) => handlePointerEnd(e, true)}
      onKeyDown={handleKeyDown}
      className={cn(
        "relative inline-flex h-[30px] w-[52px] shrink-0 touch-none select-none items-center rounded-full p-[3px] transition-colors duration-[var(--motion-control)] ease-out before:absolute before:-inset-y-2 before:-inset-x-1 before:content-[''] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-readable disabled:cursor-not-allowed disabled:opacity-45",
        visualChecked
          ? "bg-primary shadow-[inset_0_1px_2px_rgb(0_0_0/0.18),0_4px_14px_-4px_rgb(var(--primary)/0.55)]"
          : "bg-foreground/18 shadow-[inset_0_1.5px_3px_rgb(15_23_42/0.14)] dark:bg-white/20 dark:shadow-[inset_0_1.5px_3px_rgb(0_0_0/0.45)]",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none block h-6 w-6 rounded-full bg-white shadow-[0_2px_6px_rgb(15_23_42/0.24),inset_0_1px_0_rgb(255_255_255/0.95)] transition-transform duration-300 ease-(--motion-spring-snappy)",
          visualChecked ? "translate-x-[22px]" : "translate-x-0",
          dragging && "scale-x-[1.18] scale-y-[0.94] bg-white/85 ring-1 ring-white",
        )}
      />
    </button>
  );
}
