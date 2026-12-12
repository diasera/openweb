"use client";

import type { CSSProperties, HTMLAttributes, Ref } from "react";
import {
  clampGlassLook,
  useAppearancePrefs,
} from "@/lib/appearance";
import { cn } from "@/lib/utils/cn";

export type CrystalGlassClarity = "clear" | "chrome" | "sheet";

/**
 * Varian resmi Optical Crystal Liquid Glass v2:
 * - `regular`: kaca kristal optik adaptif untuk chrome, kapsul atas, tab bar, & sheet
 * - `clear`: kaca ultra-bening khusus mengambang di atas foto/video
 * - `tinted`: kaca beraksen merek untuk 1–2 CTA utama
 * - `identity`: mematikan efek kaca tanpa mengubah pohon DOM
 */
export type CrystalGlassVariant = "regular" | "clear" | "tinted" | "identity";

interface ClarityProfile {
  blurMin: number;
  blurMax: number;
  tintLightMin: number;
  tintLightMax: number;
  tintDarkMin: number;
  tintDarkMax: number;
}

const CLARITY_PROFILES: Record<CrystalGlassClarity, ClarityProfile> = {
  /** Kaca kristal ultra-jernih di atas foto/video (0% cat susu). */
  clear: {
    blurMin: 8,
    blurMax: 15,
    tintLightMin: 0.12,
    tintLightMax: 0.34,
    tintDarkMin: 0.24,
    tintDarkMax: 0.48,
  },
  /** Chrome mengambang ramping (Kapsul Atas, Tab Bar, Orb +, Toolbar). */
  chrome: {
    blurMin: 14,
    blurMax: 22,
    tintLightMin: 0.22,
    tintLightMax: 0.44,
    tintDarkMin: 0.36,
    tintDarkMax: 0.6,
  },
  /** Panel/modal/toast terangkat: tetap bening tajam dengan bokeh optik & keterbacaan AA. */
  sheet: {
    blurMin: 18,
    blurMax: 26,
    tintLightMin: 0.4,
    tintLightMax: 0.62,
    tintDarkMin: 0.48,
    tintDarkMax: 0.72,
  },
};

type CrystalGlassStyle = CSSProperties & {
  "--cg-blur"?: string;
  "--cg-blur-dark"?: string;
  "--cg-tint-light"?: string;
  "--cg-tint-dark"?: string;
};

export interface CrystalGlassProps extends HTMLAttributes<HTMLDivElement> {
  ref?: Ref<HTMLDivElement>;
  clarity?: CrystalGlassClarity;
  /** Varian semantik Liquid Glass (opsional; default menyesuaikan `clarity`). */
  variant?: CrystalGlassVariant;
  /** Menutup penuh kontainer induk (`position: absolute; inset: 0`). */
  fill?: boolean;
  /** Parameter optik opsional (dipertahankan untuk kompatibilitas kontrak prop). */
  bezel?: number;
  thickness?: number;
  zoom?: number;
}

/**
 * Mesin Optical Crystal Liquid Glass v2 terpusat (< 3 KiB, Pola Sarang Laba-Laba):
 * - Nol dependensi eksternal, nol PNG Web Worker, nol filter SVG 5-tahap di HP,
 *   dan nol efek washout putih susu (`contrast < 1` / `brightness > 1.15`).
 * - Memakai `backdrop-filter: blur(...) saturate(1.95) contrast(1.06)` + bibir Fresnel
 *   2-lapis berbias prismatik halus yang langsung merespons slider **Tampilan Kaca**
 *   di `/profil` secara real-time di semua browser (Chromium, WebKit, Gecko).
 */
export function CrystalGlass({
  ref,
  clarity = "chrome",
  variant,
  fill = false,
  bezel,
  thickness,
  zoom,
  className,
  style,
  ...props
}: CrystalGlassProps) {
  void bezel;
  void thickness;
  void zoom;
  const { glassLook } = useAppearancePrefs();

  if (variant === "identity") {
    return (
      <div
        ref={ref}
        style={fill ? { position: "absolute", inset: 0, ...style } : style}
        className={cn("text-foreground", className)}
        {...props}
      />
    );
  }

  const effectiveClarity: CrystalGlassClarity =
    variant === "clear" ? "clear" : clarity;
  const profile = CLARITY_PROFILES[effectiveClarity];
  const t = clampGlassLook(glassLook) / 100;
  // Kurva lembut agar rentang 0..30 tetap ultra-kristal bening tanpa cat susu.
  const tintCurve = Math.pow(t, 1.45);
  const blurPx = profile.blurMin + (profile.blurMax - profile.blurMin) * t;
  const tintLight =
    profile.tintLightMin +
    (profile.tintLightMax - profile.tintLightMin) * tintCurve;
  const tintDark =
    profile.tintDarkMin +
    (profile.tintDarkMax - profile.tintDarkMin) * tintCurve;

  const glassStyle: CrystalGlassStyle = {
    ...(fill ? { position: "absolute", inset: 0 } : null),
    "--cg-blur": `${blurPx.toFixed(1)}px`,
    "--cg-blur-dark": `${(blurPx + 2).toFixed(1)}px`,
    "--cg-tint-light": tintLight.toFixed(3),
    "--cg-tint-dark": tintDark.toFixed(3),
    ...style,
  };

  return (
    <div
      ref={ref}
      style={glassStyle}
      data-optical-engine="crystal-v2"
      data-glass-clarity={effectiveClarity}
      data-glass-variant={variant ?? (effectiveClarity === "clear" ? "clear" : "regular")}
      className={cn(
        "crystal-glass text-foreground",
        variant === "tinted" && "crystal-glass-tinted",
        className,
      )}
      {...props}
    />
  );
}
