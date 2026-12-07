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
 * Runtime 4D terpusat (dipasang sekali di `MotionProvider`, 0 re-render React):
 * 1. *Circadian Optics*: menyetel `--light-angle`, `--light-x/y`, `--circadian-warmth`,
 *    & `data-day-phase` secara halus mengikuti jam lokal.
 * 2. *Gyroscope HP 4D*: menulis `--gyro-x` & `--gyro-y` saat ponsel dimiringkan
 *    agar panggung 3D & kilau kaca terasa seperti jendela fisik nyata.
 * 3. *Scroll-Depth Velocity*: menulis `--scroll-vel` teredam pegas (-1..1) saat
 *    halaman digulir untuk kemiringan mikro koridor 4D lalu kembali tenang ke 0.
 */
export function useSpatial4DRuntime(): void {
  useEffect(() => {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarsePointer = window.matchMedia("(pointer: coarse)");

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

    // ---- Scroll-Depth Velocity (damped to 0 when resting) ----
    let lastScrollY = window.scrollY;
    let lastScrollTime = performance.now();
    let smoothVel = 0;
    let targetVel = 0;
    let velFrame = 0;

    const tickVelocity = () => {
      velFrame = 0;
      if (reducedMotion.matches || root.dataset.spatial === "eco") {
        smoothVel = 0;
        targetVel = 0;
        root.style.setProperty("--scroll-vel", "0");
        delete root.dataset.scrolling;
        return;
      }
      smoothVel += (targetVel - smoothVel) * 0.18;
      targetVel *= 0.82;
      if (Math.abs(smoothVel) < 0.008 && Math.abs(targetVel) < 0.008) {
        smoothVel = 0;
        targetVel = 0;
        root.style.setProperty("--scroll-vel", "0");
        delete root.dataset.scrolling;
        return;
      }
      root.dataset.scrolling = "true";
      root.style.setProperty("--scroll-vel", smoothVel.toFixed(3));
      velFrame = requestAnimationFrame(tickVelocity);
    };

    const onScroll = () => {
      if (reducedMotion.matches || root.dataset.spatial === "eco") return;
      const now = performance.now();
      const y = window.scrollY;
      const dt = Math.max(8, now - lastScrollTime);
      const velocityPxPerSec = ((y - lastScrollY) / dt) * 1000;
      lastScrollY = y;
      lastScrollTime = now;
      targetVel = Math.max(-1, Math.min(1, velocityPxPerSec / 2200));
      if (!velFrame) velFrame = requestAnimationFrame(tickVelocity);
    };

    // ---- Gyroscope 4D (perangkat sentuh / ponsel) ----
    let gyroTargetX = 0;
    let gyroTargetY = 0;
    let gyroCurX = 0;
    let gyroCurY = 0;
    let gyroFrame = 0;

    const tickGyro = () => {
      gyroFrame = 0;
      if (reducedMotion.matches || root.dataset.spatial === "eco") {
        root.style.setProperty("--gyro-x", "0");
        root.style.setProperty("--gyro-y", "0");
        return;
      }
      gyroCurX += (gyroTargetX - gyroCurX) * 0.16;
      gyroCurY += (gyroTargetY - gyroCurY) * 0.16;
      root.style.setProperty("--gyro-x", gyroCurX.toFixed(3));
      root.style.setProperty("--gyro-y", gyroCurY.toFixed(3));
      if (
        Math.abs(gyroTargetX - gyroCurX) > 0.01 ||
        Math.abs(gyroTargetY - gyroCurY) > 0.01
      ) {
        gyroFrame = requestAnimationFrame(tickGyro);
      }
    };

    const onOrientation = (event: DeviceOrientationEvent) => {
      if (!coarsePointer.matches || reducedMotion.matches || root.dataset.spatial === "eco") {
        return;
      }
      const next = normalizeGyroTilt(event.gamma, event.beta);
      gyroTargetX = next.x;
      gyroTargetY = next.y;
      if (!gyroFrame) gyroFrame = requestAnimationFrame(tickGyro);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("deviceorientation", onOrientation, { passive: true });

    return () => {
      window.clearInterval(circadianTimer);
      cancelAnimationFrame(velFrame);
      cancelAnimationFrame(gyroFrame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("deviceorientation", onOrientation);
      root.style.setProperty("--scroll-vel", "0");
      delete root.dataset.scrolling;
      root.style.setProperty("--gyro-x", "0");
      root.style.setProperty("--gyro-y", "0");
    };
  }, []);
}
