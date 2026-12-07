"use client";

import type { CSSProperties, Ref } from "react";
import { Glass, type GlassProps } from "@onlymoein/liquidglass";
import {
  computeGlassLookTokens,
  useAppearancePrefs,
} from "@/lib/appearance";
import { cn } from "@/lib/utils/cn";

export type CrystalGlassClarity = "clear" | "chrome" | "sheet";

/**
 * Varian resmi Apple Liquid Glass (iOS 26/27):
 * - `regular`: kaca adaptif standar untuk chrome, navbar, tabbar, & sheet
 * - `clear`: kaca ultra-bening khusus di atas foto/video
 * - `tinted`: kaca beraksen merek untuk 1–2 CTA utama
 * - `identity`: mematikan efek kaca tanpa mengubah pohon DOM
 */
export type CrystalGlassVariant = "regular" | "clear" | "tinted" | "identity";

const CLARITY_TRANSPARENCY: Record<CrystalGlassClarity, number> = {
  /** Kaca air paling jernih (blur ~1.3px, 0% cat putih). */
  clear: 1,
  /** Chrome mengambang: Dynamic Island, Sticky Bar (blur ~2.4px, 0% cat putih). */
  chrome: 0.96,
  /** Panel/modal/tabbar terangkat: tetap sangat bening (blur ~5.2px, 0% cat putih) & terbaca. */
  sheet: 0.86,
};

type CrystalGlassStyle = CSSProperties & {
  "--lg-transparency"?: number;
  "--lg-bezel"?: string;
  "--lg-thickness"?: string;
  "--lg-zoom"?: number;
};

export interface CrystalGlassProps extends GlassProps {
  ref?: Ref<HTMLDivElement>;
  clarity?: CrystalGlassClarity;
  /** Varian semantik Liquid Glass (opsional; default menyesuaikan `clarity`). */
  variant?: CrystalGlassVariant;
  /** Menutup penuh kontainer induk (`position: absolute; inset: 0`), menang atas `.lg-glass { position: relative }`. */
  fill?: boolean;
  /** Lebar bibir kaca (px) yang membengkokkan latar belakang (dibaca saat pengukuran awal). */
  bezel?: number;
  /** Kedalaman pembiasan tepi kaca (px). */
  thickness?: number;
  /** Faktor pembesaran optik halus di dalam lensa (bawaan library = 1). */
  zoom?: number;
}

/**
 * Primitif kaca cair iOS 27 terpusat berbasis `@onlymoein/liquidglass` (Pola Sarang Laba-Laba).
 *
 * - Mendukung semua varian Liquid Glass (`regular`, `clear`, `tinted`, `identity`).
 * - Tersambung langsung ke slider **Tampilan Kaca** (iOS 27 Look) di `/profil`
 *   sehingga seluruh Dynamic Island, Tab Bar, Orb +, Modal, & Popover ikut
 *   berubah kejernihannya secara sinkron.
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
  const { glassLook } = useAppearancePrefs();
  const lookTokens = computeGlassLookTokens(glassLook);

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
  const baseTransparency = CLARITY_TRANSPARENCY[effectiveClarity];
  const scaledTransparency = Number(
    Math.max(0.55, Math.min(1, baseTransparency * lookTokens.transparencyScale)).toFixed(3),
  );

  const glassStyle: CrystalGlassStyle = {
    ...(fill ? { position: "absolute", inset: 0 } : null),
    "--lg-transparency": scaledTransparency,
    ...(bezel !== undefined ? { "--lg-bezel": `${bezel}px` } : null),
    ...(thickness !== undefined ? { "--lg-thickness": `${thickness}px` } : null),
    ...(zoom !== undefined ? { "--lg-zoom": zoom } : null),
    ...style,
  };

  return (
    <Glass
      ref={ref}
      style={glassStyle}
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
