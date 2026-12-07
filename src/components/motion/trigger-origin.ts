"use client";

import { useEffect } from "react";

export interface TriggerOriginPoint {
  x: number;
  y: number;
  ts: number;
}

export interface OriginMorphVector {
  initialX: number;
  initialY: number;
  originX: string;
  originY: string;
}

const MAX_ORIGIN_AGE_MS = 650;

let lastOrigin: TriggerOriginPoint | null = null;

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v));
}

/**
 * Menghitung vektor morphing terarah dari koordinat tombol pemicu menuju pusat
 * layar agar Modal / Sheet terasa tumbuh langsung keluar dari kontrol asalnya
 * (Apple Liquid Glass Control-Origin Zoom Morph).
 */
export function computeOriginMorphVector(
  origin: Pick<TriggerOriginPoint, "x" | "y"> | null,
  viewportW: number,
  viewportH: number,
  maxOffset = 140,
): OriginMorphVector {
  if (!origin || viewportW <= 0 || viewportH <= 0) {
    return {
      initialX: 0,
      initialY: 28,
      originX: "50%",
      originY: "85%",
    };
  }
  const cx = viewportW / 2;
  const cy = viewportH / 2;
  const dx = clamp((origin.x - cx) * 0.38, -maxOffset, maxOffset);
  const dy = clamp((origin.y - cy) * 0.38, -maxOffset, maxOffset);
  const ox = clamp((origin.x / viewportW) * 100, 12, 88);
  const oy = clamp((origin.y / viewportH) * 100, 12, 88);
  return {
    initialX: Math.round(dx),
    initialY: Math.round(dy),
    originX: `${ox.toFixed(1)}%`,
    originY: `${oy.toFixed(1)}%`,
  };
}

/**
 * Mengambil koordinat pemicu terbaru (klik pointer atau elemen fokus keyboard)
 * bila masih segar dalam jendela 650ms.
 */
export function readRecentTriggerOrigin(): OriginMorphVector {
  if (typeof window === "undefined") {
    return computeOriginMorphVector(null, 0, 0);
  }
  const now = performance.now();
  if (lastOrigin && now - lastOrigin.ts <= MAX_ORIGIN_AGE_MS) {
    return computeOriginMorphVector(
      lastOrigin,
      window.innerWidth,
      window.innerHeight,
    );
  }
  const active = document.activeElement as HTMLElement | null;
  if (active && active !== document.body && active !== document.documentElement) {
    const rect = active.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return computeOriginMorphVector(
        { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
        window.innerWidth,
        window.innerHeight,
      );
    }
  }
  return computeOriginMorphVector(null, window.innerWidth, window.innerHeight);
}

/**
 * Pelacak asal klik/sentuhan tunggal di root (`MotionProvider`, Pola Sarang Laba-Laba).
 * Nol re-render React, nol mutasi DOM.
 */
export function useTriggerOriginTracker() {
  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      lastOrigin = { x: event.clientX, y: event.clientY, ts: performance.now() };
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      const el = event.target as HTMLElement | null;
      if (!el?.getBoundingClientRect) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        lastOrigin = {
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
          ts: performance.now(),
        };
      }
    };
    window.addEventListener("pointerdown", onPointerDown, {
      capture: true,
      passive: true,
    });
    window.addEventListener("keydown", onKeyDown, {
      capture: true,
      passive: true,
    });
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, []);
}
