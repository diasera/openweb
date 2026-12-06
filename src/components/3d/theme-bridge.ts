import { Color } from "three";

export type NormalizedRgb = readonly [r: number, g: number, b: number];

export interface ThemePalette3D {
  dark: boolean;
  bg: NormalizedRgb;
  glowA: NormalizedRgb;
  glowB: NormalizedRgb;
  glowC: NormalizedRgb;
  primary: NormalizedRgb;
  accent: NormalizedRgb;
  foreground: NormalizedRgb;
}

export interface ThreeThemeColors {
  dark: boolean;
  bg: Color;
  glowA: Color;
  glowB: Color;
  glowC: Color;
  primary: Color;
  accent: Color;
  foreground: Color;
}

export function parseCssRgbTriplet(
  raw: string,
  fallback: NormalizedRgb,
): NormalizedRgb {
  const parts = raw
    .trim()
    .split(/[\s,/]+/)
    .map(Number);
  if (parts.length < 3 || parts.slice(0, 3).some((n) => !Number.isFinite(n))) {
    return fallback;
  }
  return [
    Math.max(0, Math.min(1, parts[0]! / 255)),
    Math.max(0, Math.min(1, parts[1]! / 255)),
    Math.max(0, Math.min(1, parts[2]! / 255)),
  ];
}

/**
 * Membaca palet warna aktif dari CSS variables `:root` (sinkron dengan 5 preset
 * tema Admin, warna merek kustom, serta mode Terang / Gelap).
 */
export function readThemePalette3D(): ThemePalette3D {
  if (typeof window === "undefined") {
    return {
      dark: false,
      bg: [0.89, 0.92, 0.96],
      glowA: [0.22, 0.74, 0.97],
      glowB: [0.51, 0.55, 0.97],
      glowC: [0.96, 0.45, 0.71],
      primary: [0.9, 0.0, 0.14],
      accent: [1.0, 0.23, 0.36],
      foreground: [0.06, 0.09, 0.16],
    };
  }
  const root = document.documentElement;
  const style = getComputedStyle(root);
  const dark = root.classList.contains("dark");
  const primary = parseCssRgbTriplet(
    style.getPropertyValue("--primary"),
    [0.9, 0.0, 0.14],
  );
  return {
    dark,
    bg: parseCssRgbTriplet(
      style.getPropertyValue("--bg"),
      dark ? [0.03, 0.04, 0.07] : [0.89, 0.92, 0.96],
    ),
    glowA: parseCssRgbTriplet(
      style.getPropertyValue("--canvas-a"),
      [0.22, 0.74, 0.97],
    ),
    glowB: parseCssRgbTriplet(
      style.getPropertyValue("--canvas-b"),
      [0.51, 0.55, 0.97],
    ),
    glowC: parseCssRgbTriplet(
      style.getPropertyValue("--canvas-c"),
      [0.96, 0.45, 0.71],
    ),
    primary,
    accent: parseCssRgbTriplet(style.getPropertyValue("--accent"), primary),
    foreground: parseCssRgbTriplet(
      style.getPropertyValue("--foreground"),
      dark ? [0.96, 0.97, 0.99] : [0.06, 0.09, 0.16],
    ),
  };
}

export function paletteToThreeColors(palette: ThemePalette3D): ThreeThemeColors {
  return {
    dark: palette.dark,
    bg: new Color(palette.bg[0], palette.bg[1], palette.bg[2]),
    glowA: new Color(palette.glowA[0], palette.glowA[1], palette.glowA[2]),
    glowB: new Color(palette.glowB[0], palette.glowB[1], palette.glowB[2]),
    glowC: new Color(palette.glowC[0], palette.glowC[1], palette.glowC[2]),
    primary: new Color(palette.primary[0], palette.primary[1], palette.primary[2]),
    accent: new Color(palette.accent[0], palette.accent[1], palette.accent[2]),
    foreground: new Color(
      palette.foreground[0],
      palette.foreground[1],
      palette.foreground[2],
    ),
  };
}

/**
 * Mengamati perubahan tema (Terang/Gelap & 5 preset Admin) secara terpusat.
 */
export function observeThemeChanges(
  onChange: (palette: ThemePalette3D) => void,
): () => void {
  if (typeof document === "undefined") return () => {};
  const observer = new MutationObserver(() => {
    onChange(readThemePalette3D());
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "data-theme-preset", "style"],
  });
  return () => observer.disconnect();
}

export function rgbToCss(rgb: NormalizedRgb, alpha = 1): string {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
