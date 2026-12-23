"use client";

import dynamic from "next/dynamic";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { onDemand } from "@/components/ui/on-demand";
import { useAppearancePrefs } from "@/lib/appearance";
import { useViewportMode } from "@/lib/hooks/use-viewport-mode";
import { networkConnection, prefersSaveData } from "@/lib/utils/network";
import { createScrollFrameBudget } from "./math";

const LiquidBackdrop = onDemand(() =>
  dynamic(() => import("../public/liquid-backdrop").then((mod) => mod.LiquidBackdrop), {
    ssr: false,
  }),
);

const LIGHT_MEDIA =
  "(prefers-contrast: more), (forced-colors: active), (prefers-reduced-transparency: reduce)";

function prefersLightGraphics() {
  return matchMedia(LIGHT_MEDIA).matches || prefersSaveData();
}

function subscribePreferences(notify: () => void) {
  const media = matchMedia(LIGHT_MEDIA);
  const network = networkConnection();
  media.addEventListener("change", notify);
  network?.addEventListener?.("change", notify);
  return () => {
    media.removeEventListener("change", notify);
    network?.removeEventListener?.("change", notify);
  };
}

const GraphicsContext = createContext({
  enabled: false,
  lite: false,
  backdropReady: false,
  reportFailure: () => {},
});

export function useGraphics() {
  return useContext(GraphicsContext);
}

/** Gunakan kanvas asli. Biarkan peramban menolak jalur grafis yang terlalu berat. */
export function openGraphicsContext(
  canvas: HTMLCanvasElement,
  options: WebGLContextAttributes,
) {
  try {
    return canvas.getContext("webgl2", {
      ...options,
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
}

/**
 * Satu kebijakan untuk seluruh tab. Tidak membaca identitas GPU, membuat
 * kanvas uji, atau menimpa pilihan pengunjung yang tersimpan di Profil.
 */
export function GraphicsProvider({ children }: { children: ReactNode }) {
  const viewport = useViewportMode();
  const { spatialMode } = useAppearancePrefs();
  const preferLite = useSyncExternalStore(subscribePreferences, prefersLightGraphics, () => false);
  const [status, setStatus] = useState<"initial" | "ready" | "limited">("initial");
  const lite = spatialMode === "eco" || preferLite || status === "limited";
  const enabled = viewport !== "ssr" && !lite;
  const desktop = enabled && viewport === "desktop";
  const reportReady = useCallback(() => {
    setStatus((current) => current === "limited" ? current : "ready");
  }, []);
  const reportFailure = useCallback(() => setStatus("limited"), []);

  useEffect(() => {
    const root = document.documentElement;
    if (lite) root.dataset.renderQuality = "lite";
    return () => {
      if (lite) delete root.dataset.renderQuality;
    };
  }, [lite]);

  useEffect(() => {
    if (!enabled) return;
    const overBudget = createScrollFrameBudget();
    let frame = 0;
    let previous = 0;
    let lastScroll = 0;
    const sample = (now: number) => {
      frame = 0;
      if (document.hidden || now - lastScroll > 120) {
        previous = 0;
        overBudget(0);
        return;
      }
      if (previous && overBudget(now - previous)) {
        reportFailure();
        return;
      }
      previous = now;
      frame = requestAnimationFrame(sample);
    };
    const onScroll = () => {
      lastScroll = performance.now();
      if (!frame) frame = requestAnimationFrame(sample);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [enabled, reportFailure]);

  return (
    <GraphicsContext value={{ enabled, lite, backdropReady: desktop && status === "ready", reportFailure }}>
      {desktop && (
        <LiquidBackdrop
          onReady={reportReady}
          onUnavailable={reportFailure}
          whenFailed={null}
        />
      )}
      {children}
    </GraphicsContext>
  );
}
