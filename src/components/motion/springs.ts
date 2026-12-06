import type { Transition } from "motion/react";

/**
 * Kurva pegas tunggal aplikasi (Motion v15 — Pola Sarang Laba-Laba).
 * Seluruh dialog, sheet, lightbox, dynamic island, dan layout pill berbagi
 * konstanta fisika yang konsisten dengan karakter liquid-spatial yang tenang.
 */
export const SPRING_SMOOTH: Transition = {
  type: "spring",
  stiffness: 320,
  damping: 32,
  mass: 0.9,
};

export const SPRING_SNAPPY: Transition = {
  type: "spring",
  stiffness: 460,
  damping: 34,
  mass: 0.8,
};

export const SPRING_BOUNCY: Transition = {
  type: "spring",
  stiffness: 360,
  damping: 24,
  mass: 0.85,
};

export const SPRING_SHEET: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 36,
  mass: 0.92,
};

export const TWEEN_FAST: Transition = {
  duration: 0.16,
  ease: [0.16, 1, 0.3, 1],
};

/**
 * Proyeksi posisi akhir gestur usap (momentum flick) agar keputusan dismiss
 * terasa alami bahkan pada jentikan jari pendek yang cepat.
 */
export function projectMomentum(
  positionPx: number,
  velocityPxPerSec: number,
  factor = 0.18,
): number {
  return positionPx + velocityPxPerSec * factor;
}

/** Hambatan elastis saat menarik sheet melewati batas atas (rubber-band iOS). */
export function rubberBand(offset: number, maxStretch = 28): number {
  if (offset >= 0) return offset;
  return -Math.min(maxStretch, Math.sqrt(-offset) * 2.2);
}
