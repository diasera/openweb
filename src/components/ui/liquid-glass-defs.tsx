"use client";

import { useEffect, useState } from "react";
import {
  getLiquidGlassMaps,
  supportsChromiumBackdropSvg,
  type LiquidGlassMaps,
} from "@/lib/liquid-glass/optics";
import { LiquidGlassFilterDef } from "./liquid-glass-surface";

interface GlobalGlassMaps {
  pill: LiquidGlassMaps;
  orb: LiquidGlassMaps;
  sheet: LiquidGlassMaps;
}

/**
 * Definisi filter SVG global berbasis `src/lib/liquid-glass/optics.ts` (Hukum Snell
 * + profil convex_squircle + Fresnel specular + dispersi kromatik) untuk elemen
 * kaca berbasis CSS (`.glass`, `.glass-button`, `.sheet-panel`, badge, pil).
 */
export function LiquidGlassDefs() {
  const [maps, setMaps] = useState<GlobalGlassMaps | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const reduceTransparency = window.matchMedia(
      "(prefers-reduced-transparency: reduce)",
    ).matches;
    const moreContrast = window.matchMedia("(prefers-contrast: more)").matches;

    if (reduceTransparency || moreContrast || !supportsChromiumBackdropSvg()) {
      delete root.dataset.lgRefract;
      return;
    }

    const frame = requestAnimationFrame(() => {
      const pill = getLiquidGlassMaps({
        width: 240,
        height: 48,
        radius: 24,
        variant: "clear",
      });
      const orb = getLiquidGlassMaps({
        width: 56,
        height: 56,
        radius: 28,
        variant: "orb",
      });
      const sheet = getLiquidGlassMaps({
        width: 384,
        height: 320,
        radius: 28,
        variant: "panel",
      });
      if (pill && orb && sheet) {
        setMaps({ pill, orb, sheet });
        root.dataset.lgRefract = "1";
      }
    });

    return () => {
      cancelAnimationFrame(frame);
      delete root.dataset.lgRefract;
    };
  }, []);

  if (!maps) return null;

  return (
    <svg
      aria-hidden="true"
      width="0"
      height="0"
      className="pointer-events-none fixed left-0 top-0 h-0 w-0 overflow-hidden"
    >
      <defs>
        <LiquidGlassFilterDef id="lg-refract-pill" maps={maps.pill} variant="clear" />
        <LiquidGlassFilterDef id="lg-refract-orb" maps={maps.orb} variant="orb" />
        <LiquidGlassFilterDef id="lg-refract-sheet" maps={maps.sheet} variant="panel" />
      </defs>
    </svg>
  );
}
