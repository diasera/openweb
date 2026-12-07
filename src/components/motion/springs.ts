import type { Transition } from "motion/react";

/**
 * Kurva pegas tunggal aplikasi (Motion v15 — Pola Sarang Laba-Laba).
 * Seluruh dialog, sheet, lightbox, Kapsul Atas, dan layout pill berbagi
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

/**
 * Kalibrasi optik optik modern Presisi (Pola Sarang Laba-Laba):
 * - JELLY: pantulan elastis cubitan/tarikan kaca (~440ms, 2 pantulan organik tajam).
 * - TRAVEL: lintasan tetesan kaca berpindah antar menu/segmen.
 * - LIFT: pembesaran pop-out & pendaratan tetesan pembesar (magnifying droplet).
 */
export const SPRING_LIQUID_JELLY = {
  stiffness: 360,
  damping: 18,
  mass: 0.78,
} as const;

export const SPRING_LIQUID_TRAVEL = {
  stiffness: 460,
  damping: 30,
  mass: 0.7,
} as const;

export const SPRING_LIQUID_LIFT = {
  stiffness: 420,
  damping: 22,
  mass: 0.66,
} as const;

export const SPRING_LIQUID_PILL: Transition = {
  type: "spring",
  ...SPRING_LIQUID_LIFT,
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

/** Hambatan elastis saat menarik sheet melewati batas atas (rubber-band antarmuka modern). */
export function rubberBand(offset: number, maxStretch = 28): number {
  if (offset >= 0) return offset;
  return -Math.min(maxStretch, Math.sqrt(-offset) * 2.2);
}

/**
 * Hambatan elastis dua arah (simetris positif & negatif) dengan turunan mulus
 * untuk cubitan jeli Liquid Glass pada segala sumbu.
 */
export function rubberBandSigned(offset: number, maxStretch = 24): number {
  if (offset === 0 || maxStretch <= 0) return 0;
  const sign = offset < 0 ? -1 : 1;
  const abs = Math.abs(offset);
  return sign * ((abs * maxStretch) / (abs + maxStretch * 1.45));
}
