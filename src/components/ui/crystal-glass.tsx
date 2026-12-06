"use client";

import type { CSSProperties, Ref } from "react";
import { Glass, type GlassProps } from "@onlymoein/liquidglass";
import { cn } from "@/lib/utils/cn";

export type CrystalGlassClarity = "clear" | "chrome" | "sheet";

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
 * Menyatukan konfigurasi mode bening sejati (`--lg-transparency: 0.78..1`, 0% cat susu),
 * sudut squircle kontinu Apple, pembiasan tepi Web Worker SDF, dan bingkai spekular 9-slice
 * untuk Dynamic Island, Tab Bar, Orb +, Modal, Popover, dan panel melayang.
 */
export function CrystalGlass({
  ref,
  clarity = "chrome",
  fill = false,
  bezel,
  thickness,
  zoom,
  className,
  style,
  ...props
}: CrystalGlassProps) {
  const glassStyle: CrystalGlassStyle = {
    ...(fill ? { position: "absolute", inset: 0 } : null),
    "--lg-transparency": CLARITY_TRANSPARENCY[clarity],
    ...(bezel !== undefined ? { "--lg-bezel": `${bezel}px` } : null),
    ...(thickness !== undefined ? { "--lg-thickness": `${thickness}px` } : null),
    ...(zoom !== undefined ? { "--lg-zoom": zoom } : null),
    ...style,
  };

  return (
    <Glass
      ref={ref}
      style={glassStyle}
      className={cn("crystal-glass text-foreground", className)}
      {...props}
    />
  );
}
