"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * `false` saat render server dan pass hidrasi pertama, `true` sesudahnya.
 * Pusat pola "nilai khusus browser" agar markup server tetap deterministik.
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, () => false);
}

interface SharedClock {
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => number;
}

/** Satu interval per resolusi untuk seluruh halaman, bukan satu per komponen. */
const clocks = new Map<number, SharedClock>();

function sharedClock(intervalMs: number): SharedClock {
  const existing = clocks.get(intervalMs);
  if (existing) return existing;

  let now = 0;
  let timer: ReturnType<typeof setInterval> | null = null;
  let visBound = false;
  const listeners = new Set<() => void>();

  const tick = () => {
    now = Date.now();
    for (const notify of listeners) notify();
  };

  const startTimer = () => {
    if (timer || listeners.size === 0) return;
    if (typeof document !== "undefined" && document.hidden) return;
    timer = setInterval(tick, intervalMs);
  };

  const stopTimer = () => {
    if (!timer) return;
    clearInterval(timer);
    timer = null;
  };

  const onVisibility = () => {
    if (document.hidden) {
      stopTimer();
    } else if (listeners.size > 0) {
      tick();
      startTimer();
    }
  };

  const clock: SharedClock = {
    subscribe(listener) {
      listeners.add(listener);
      if (listeners.size === 1) {
        now = Date.now();
        if (typeof document !== "undefined" && !visBound) {
          document.addEventListener("visibilitychange", onVisibility);
          visBound = true;
        }
        startTimer();
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
          stopTimer();
          if (typeof document !== "undefined" && visBound) {
            document.removeEventListener("visibilitychange", onVisibility);
            visBound = false;
          }
          // Tanpa ini mount berikutnya sempat merender dengan jam basi
          // (label/hitung mundur meloncat sesudah paint pertama).
          now = 0;
        }
      };
    },
    // Snapshot di-cache: React mewajibkan nilai stabil di antara dua panggilan.
    getSnapshot: () => (now ||= Date.now()),
  };
  clocks.set(intervalMs, clock);
  return clock;
}

/**
 * Waktu sekarang di klien yang berdetak tiap `intervalMs` (bawaan per detik
 * untuk hitung mundur; per menit cukup untuk label "2 jam lalu").
 * Otomatis berhenti saat tab tersembunyi, dan bila `enabled = false` tidak
 * mendaftarkan timer sama sekali (`null` saat server/hidrasi atau nonaktif).
 */
export function useNow(intervalMs = 1000, enabled = true): number | null {
  const hydrated = useHydrated();
  const clock = sharedClock(intervalMs);
  const tick = useSyncExternalStore(
    enabled ? clock.subscribe : noopSubscribe,
    enabled ? clock.getSnapshot : () => 0,
    () => 0,
  );
  return hydrated && enabled ? tick : null;
}
