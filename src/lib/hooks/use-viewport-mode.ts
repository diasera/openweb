"use client";

import { useSyncExternalStore } from "react";

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

export type ViewportMode = "ssr" | "mobile" | "desktop";

function subscribeDesktopMedia(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getViewportModeSnapshot(): ViewportMode {
  if (typeof window === "undefined") return "ssr";
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches ? "desktop" : "mobile";
}

function getViewportModeServerSnapshot(): ViewportMode {
  return "ssr";
}

/**
 * Hook tunggal deteksi breakpoint desktop (>= 1024px) berbasis `useSyncExternalStore`
 * (Pola Sarang Laba-Laba) agar chrome mobile & desktop hanya memasang hook/pegas
 * milik viewport yang aktif — nol `ResizeObserver` atau `useSpring` menganggur.
 */
export function useViewportMode(): ViewportMode {
  return useSyncExternalStore(
    subscribeDesktopMedia,
    getViewportModeSnapshot,
    getViewportModeServerSnapshot,
  );
}
