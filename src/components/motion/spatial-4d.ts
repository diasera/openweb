"use client";

import { useEffect } from "react";

export type DayOpticalPhase = "dawn" | "day" | "golden" | "night";

export interface CircadianLighting {
  phase: DayOpticalPhase;
  /** Sudut gradien spekular bibir kaca (derajat). */
  angleDeg: number;
  /** Posisi sumber cahaya normalisasi X (0..100%). */
  lightX: number;
  /** Posisi sumber cahaya normalisasi Y (0..100%). */
  lightY: number;
  /** Kehangatan halus golden-hour (0..0.28) untuk aurora & tepi kaca. */
  warmth: number;
}

export type HapticKind = "tick" | "tap" | "confirm";

const HAPTIC_PATTERNS: Record<HapticKind, number | number[]> = {
  tick: 5,
  tap: 9,
  confirm: [6, 22, 10],
};

/**
 * Menghitung pencahayaan optik 4D berdasarkan jam lokal pengunjung (*Circadian Optics*).
 * Fungsi murni (deterministik, dapat diuji unit) tanpa ketergantungan DOM.
 */
export function computeCircadianLighting(date: Date): CircadianLighting {
  const hour = date.getHours() + date.getMinutes() / 60;
  if (hour >= 5 && hour < 10) {
    return { phase: "dawn", angleDeg: 128, lightX: 24, lightY: 16, warmth: 0.08 };
  }
  if (hour >= 10 && hour < 16) {
    return { phase: "day", angleDeg: 152, lightX: 50, lightY: 10, warmth: 0 };
  }
  if (hour >= 16 && hour < 19.5) {
    return { phase: "golden", angleDeg: 206, lightX: 78, lightY: 18, warmth: 0.24 };
  }
  return { phase: "night", angleDeg: 166, lightX: 54, lightY: 14, warmth: 0 };
}

/**
 * Menormalkan kemiringan giroskop HP (`gamma` kiri/kanan, `beta` atas/bawah)
 * ke rentang `[-1, 1]` dengan zona mati halus agar tangan gemetar tidak memicu goyang.
 */
export function normalizeGyroTilt(
  gamma: number | null | undefined,
  beta: number | null | undefined,
  restBeta = 45,
): { x: number; y: number } {
  const rawX = typeof gamma === "number" && Number.isFinite(gamma) ? gamma / 32 : 0;
  const rawY =
    typeof beta === "number" && Number.isFinite(beta) ? (beta - restBeta) / 32 : 0;
  const clampDeadzone = (v: number) => {
    const clamped = Math.max(-1, Math.min(1, v));
    if (Math.abs(clamped) < 0.06) return 0;
    return Number(clamped.toFixed(3));
  };
  return { x: clampDeadzone(rawX), y: clampDeadzone(rawY) };
}

/**
 * Umpan balik taktil mikro terpusat (Pola Sarang Laba-Laba) untuk perangkat
 * yang mendukung Vibration API. Otomatis diam di mode Hemat Daya (`eco`) atau
 * ketika pengguna memilih `prefers-reduced-motion: reduce`.
 */
export function triggerHaptic(kind: HapticKind = "tick"): void {
  if (typeof window === "undefined" || typeof navigator === "undefined") return;
  if (typeof navigator.vibrate !== "function") return;
  if (document.documentElement.dataset.spatial === "eco") return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  try {
    navigator.vibrate(HAPTIC_PATTERNS[kind]);
  } catch {
    // Abaikan jika browser memblokir vibrasi sebelum gestur pengguna.
  }
}

/**
 * Runtime optik circadian terpusat (dipasang sekali di `MotionProvider`, 0 re-render React,
 * 0 mutasi per-frame di `<html>`):
 * - Menyetel `--light-angle`, `--light-x/y`, `--circadian-warmth`, & `data-day-phase`
 *   sekali saat mount lalu diperbarui tiap 15 menit.
 * - Sengaja TIDAK menulis `--scroll-vel` atau `--gyro-x/y` pada `document.documentElement`
 *   agar browser HP terbebas dari full-document Recalculate Style 60–120Hz.
 */
export function useSpatial4DRuntime(): void {
  useEffect(() => {
    const root = document.documentElement;

    const applyCircadian = () => {
      const lighting = computeCircadianLighting(new Date());
      root.dataset.dayPhase = lighting.phase;
      root.style.setProperty("--light-angle", `${lighting.angleDeg}deg`);
      root.style.setProperty("--light-x", `${lighting.lightX}%`);
      root.style.setProperty("--light-y", `${lighting.lightY}%`);
      root.style.setProperty("--circadian-warmth", String(lighting.warmth));
    };

    applyCircadian();
    const circadianTimer = window.setInterval(applyCircadian, 15 * 60 * 1000);

    return () => {
      window.clearInterval(circadianTimer);
    };
  }, []);
}
