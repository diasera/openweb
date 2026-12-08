/**
 * Pembaca & pengamat palet warna tema DOM terpusat (Pola Sarang Laba-Laba).
 *
 * Nol ketergantungan Three.js agar dapat dipakai bersama oleh `LiquidBackdrop`
 * (root bundle) maupun `theme-bridge.ts` (chunk 3D dinamis) tanpa menduplikasi
 * parser RGB atau memicu badai `MutationObserver` pada atribut `style`.
 */

export type NormalizedRgb = readonly [r: number, g: number, b: number];

export interface DomThemePalette {
  dark: boolean;
  bg: NormalizedRgb;
  glowA: NormalizedRgb;
  glowB: NormalizedRgb;
  glowC: NormalizedRgb;
  primary: NormalizedRgb;
  accent: NormalizedRgb;
  foreground: NormalizedRgb;
}

export const THEME_UPDATED_EVENT = "openweb:theme-updated";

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

export function readDomThemePalette(): DomThemePalette {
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

function paletteSignature(p: DomThemePalette): string {
  const fmt = (rgb: NormalizedRgb) =>
    `${Math.round(rgb[0] * 255)},${Math.round(rgb[1] * 255)},${Math.round(rgb[2] * 255)}`;
  return `${p.dark ? 1 : 0}|${fmt(p.bg)}|${fmt(p.glowA)}|${fmt(p.glowB)}|${fmt(p.glowC)}|${fmt(p.primary)}|${fmt(p.accent)}|${fmt(p.foreground)}`;
}

/**
 * Mengamati perubahan tema (Terang/Gelap & 5 preset Admin) tanpa memantau
 * atribut `style` agar mutasi `--scroll-vel`/`--gyro-*`/`--audio-*` 60fps
 * tidak pernah memicu rebuild GPU/PMREM atau `getComputedStyle`.
 */
export function observeDomThemeChanges(
  onChange: (palette: DomThemePalette) => void,
): () => void {
  if (typeof document === "undefined") return () => {};
  let lastSig = paletteSignature(readDomThemePalette());

  const notifyIfChanged = () => {
    const next = readDomThemePalette();
    const sig = paletteSignature(next);
    if (sig === lastSig) return;
    lastSig = sig;
    onChange(next);
  };

  const observer = new MutationObserver(notifyIfChanged);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "data-theme", "data-theme-preset"],
  });
  window.addEventListener(THEME_UPDATED_EVENT, notifyIfChanged);

  return () => {
    observer.disconnect();
    window.removeEventListener(THEME_UPDATED_EVENT, notifyIfChanged);
  };
}

export function rgbToCss(rgb: NormalizedRgb, alpha = 1): string {
  const r = Math.round(rgb[0] * 255);
  const g = Math.round(rgb[1] * 255);
  const b = Math.round(rgb[2] * 255);
  return alpha >= 1 ? `rgb(${r}, ${g}, ${b})` : `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
