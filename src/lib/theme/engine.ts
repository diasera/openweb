import type { ThemeTokens } from "@/lib/db/rows";
import {
  apcaContrastLc,
  formatOklch,
  mixOklabRgb,
  oklchToRgb,
  parseHexRgb,
  rgbContrastRatio,
  rgbToOklch,
  type Rgb,
} from "@/lib/utils/color";
import {
  DEFAULT_THEME_HEX,
  DEFAULT_THEME_PRESET,
  getThemePreset,
  resolveThemePreset,
  type ModeSurfaceTokens,
  type ThemePresetId,
} from "./presets";

const MIN_TEXT_CONTRAST = 4.5;
const MIN_LIGHT_APCA_LC = 55;
const MIN_DARK_APCA_LC = 42;
/** Chip & ubin memakai bg-primary/10–12; teks readable harus AA di atasnya juga. */
const PRIMARY_TINT = 0.12;

/**
 * Warna tersulit panel halaman Pin, yang latarnya ikut cahaya foto: foto hitam
 * di tema terang, foto putih di tema gelap (sudah termasuk tabir dan alas
 * panel di pin.module.css). Aksen di atasnya dihitung terhadap warna ini.
 */
export const PHOTO_PANEL: Record<"light" | "dark", Rgb> = {
  light: [200, 202, 206],
  dark: [74, 76, 84],
};

/**
 * Token tema yang boleh di-override secara langsung dari menu Setting. Nilai =
 * channel RGB (mis. "217 54 42"). Dipakai layout (inject :root) & form Setting.
 */
const THEME_KEYS = [
  "bg",
  "surface",
  "surface-2",
  "border",
  "foreground",
  "muted",
  "primary",
  "primary-foreground",
  "accent",
  "danger",
  "success",
  "warning",
] as const;

function parseRgbChannels(value: unknown): Rgb | null {
  if (typeof value !== "string") return null;
  const parts = value.trim().split(/\s+/);
  if (parts.length !== 3) return null;
  const channels = parts.map(Number);
  if (
    channels.some(
      (channel) =>
        !Number.isInteger(channel) || channel < 0 || channel > 255,
    )
  ) {
    return null;
  }
  return [channels[0]!, channels[1]!, channels[2]!];
}

function rgbChannels(rgb: Rgb): string {
  return rgb.join(" ");
}

/** Nilai legacy dari database tetap harus berupa tepat tiga channel RGB. */
function normalizeRgbChannels(value: unknown): string | null {
  const parsed = parseRgbChannels(value);
  return parsed ? rgbChannels(parsed) : null;
}

function meetsDualContrast(
  candidate: Rgb,
  backgrounds: readonly Rgb[],
  minApca: number,
): boolean {
  return backgrounds.every(
    (bg) =>
      rgbContrastRatio(candidate, bg) >= MIN_TEXT_CONTRAST &&
      Math.abs(apcaContrastLc(candidate, bg)) >= minApca,
  );
}

/**
 * Geser kecerahan perseptual (OKLCH Lightness `L`) seperlunya tanpa mengubah
 * Hue asli warna merek hingga lolos kontras ganda WCAG 2.2 AA & APCA pada
 * seluruh latar (`bg`, `surface`, dan `bg-primary/12`).
 */
function readablePrimaryOklch(
  primary: Rgb,
  backgrounds: readonly Rgb[],
  direction: "darker" | "lighter",
  fallback: Rgb,
): Rgb {
  const minApca = direction === "darker" ? MIN_LIGHT_APCA_LC : MIN_DARK_APCA_LC;
  if (meetsDualContrast(primary, backgrounds, minApca)) return primary;

  const base = rgbToOklch(primary);
  const targetL = direction === "darker" ? 0.14 : 0.92;
  const steps = 80;
  for (let step = 1; step <= steps; step += 1) {
    const t = step / steps;
    const nextL = base.l + (targetL - base.l) * t;
    const chromaScale = direction === "lighter" ? 1 - t * 0.08 : 1 - t * 0.05;
    const candidate = oklchToRgb({
      l: nextL,
      c: Math.max(0, base.c * chromaScale),
      h: base.h,
    });
    if (meetsDualContrast(candidate, backgrounds, minApca)) {
      return candidate;
    }
  }
  return fallback;
}

function withPrimaryTints(backgrounds: readonly Rgb[], primary: Rgb): Rgb[] {
  return [
    ...backgrounds,
    ...backgrounds.map((background) =>
      mixOklabRgb(background, primary, PRIMARY_TINT),
    ),
  ];
}

function primaryStrongOklch(primary: Rgb): Rgb {
  const oklch = rgbToOklch(primary);
  return oklchToRgb({
    l: Math.max(0.18, oklch.l - 0.095),
    c: Math.min(0.32, oklch.c * 1.04),
    h: oklch.h,
  });
}

function darkModeBrandLift(brand: Rgb): Rgb {
  const oklch = rgbToOklch(brand);
  if (oklch.l >= 0.62) return brand;
  return oklchToRgb({
    l: Math.min(0.63, oklch.l + 0.05),
    c: Math.min(0.28, oklch.c),
    h: oklch.h,
  });
}

function primaryForeground(primary: Rgb): Rgb {
  const darkInk: Rgb = [20, 20, 22];
  const lightInk: Rgb = [255, 255, 255];
  const darkRatio = rgbContrastRatio(primary, darkInk);
  const lightRatio = rgbContrastRatio(primary, lightInk);
  if (lightRatio >= MIN_TEXT_CONTRAST && darkRatio < MIN_TEXT_CONTRAST) {
    return lightInk;
  }
  if (darkRatio >= MIN_TEXT_CONTRAST && lightRatio < MIN_TEXT_CONTRAST) {
    return darkInk;
  }
  const darkScore = Math.abs(apcaContrastLc(darkInk, primary));
  const lightScore = Math.abs(apcaContrastLc(lightInk, primary));
  if (Math.abs(darkScore - lightScore) > 8) {
    return darkScore > lightScore ? darkInk : lightInk;
  }
  return darkRatio >= lightRatio ? darkInk : lightInk;
}

function modeSurfaceDeclarations(tokens: ModeSurfaceTokens): string[] {
  return [
    `--bg:${rgbChannels(tokens.bg)};`,
    `--surface:${rgbChannels(tokens.surface)};`,
    `--surface-2:${rgbChannels(tokens.surface2)};`,
    `--surface-elevated:${rgbChannels(tokens.surfaceElevated)};`,
    `--border:${rgbChannels(tokens.border)};`,
    `--foreground:${rgbChannels(tokens.foreground)};`,
    `--muted:${rgbChannels(tokens.muted)};`,
    `--canvas-a:${rgbChannels(tokens.canvasGlowA)};`,
    `--canvas-b:${rgbChannels(tokens.canvasGlowB)};`,
    `--canvas-c:${rgbChannels(tokens.canvasGlowC)};`,
    `--glass-bg:${tokens.glassBg};`,
    `--glass-bg-strong:${tokens.glassBgStrong};`,
    `--glass-card-bg:${tokens.glassCardBg};`,
    `--glass-well-bg:${tokens.glassWellBg};`,
    `--glass-edge-dark:${tokens.glassEdgeDark};`,
    `--glass-card-border:${tokens.glassCardBorder};`,
    `--glass-border:${tokens.glassBorder};`,
    `--elevation-soft:${tokens.elevationSoft};`,
    `--elevation-raised:${tokens.elevationRaised};`,
  ];
}

/**
 * Evaluasi kontras merek pada mode terang & gelap preset terpilih untuk
 * ditampilkan langsung pada kartu pratinjau Admin → Pengaturan → Identitas.
 */
export function evaluateBrandContrast(
  primaryHex: string,
  presetId: ThemePresetId = DEFAULT_THEME_PRESET,
): {
  lightRatio: number;
  darkRatio: number;
  lightApca: number;
  darkApca: number;
  lightReadableHex: string;
  darkReadableHex: string;
} {
  const preset = getThemePreset(presetId);
  const primary = parseHexRgb(primaryHex) ?? parseHexRgb(DEFAULT_THEME_HEX.primary)!;
  const darkPrimary = darkModeBrandLift(primary);

  const lightBgs = [preset.light.bg, preset.light.surface];
  const darkBgs = [preset.dark.bg, preset.dark.surface];

  const lightReadable = readablePrimaryOklch(
    primary,
    withPrimaryTints(lightBgs, primary),
    "darker",
    preset.light.foreground,
  );
  const darkReadable = readablePrimaryOklch(
    darkPrimary,
    withPrimaryTints(darkBgs, darkPrimary),
    "lighter",
    preset.dark.foreground,
  );

  return {
    lightRatio: Number(rgbContrastRatio(lightReadable, preset.light.surface).toFixed(1)),
    darkRatio: Number(rgbContrastRatio(darkReadable, preset.dark.surface).toFixed(1)),
    lightApca: Math.round(Math.abs(apcaContrastLc(lightReadable, preset.light.surface))),
    darkApca: Math.round(Math.abs(apcaContrastLc(darkReadable, preset.dark.surface))),
    lightReadableHex: rgbChannelsToHex(rgbChannels(lightReadable)),
    darkReadableHex: rgbChannelsToHex(rgbChannels(darkReadable)),
  };
}

/** Bangun CSS `:root{…}.dark{…}` dari theme tersimpan. null bila tak ada override. */
export function themeCss(theme: ThemeTokens | null | undefined): string | null {
  if (!theme) return null;

  const presetId = resolveThemePreset(theme);
  const preset = getThemePreset(presetId);
  const hasCustomPreset = presetId !== DEFAULT_THEME_PRESET;

  const rootLines: string[] = [];
  const darkLines: string[] = [];

  if (hasCustomPreset) {
    rootLines.push(
      ...modeSurfaceDeclarations(preset.light),
      `--surface-radius-ios:${preset.radius.ios};`,
      `--surface-radius-lg:${preset.radius.iosLg};`,
      `--surface-radius-card:${preset.radius.card};`,
      `--surface-radius-pin:${preset.radius.pin};`,
      `--grain-opacity:${preset.grainOpacity};`,
    );
    darkLines.push(...modeSurfaceDeclarations(preset.dark));
  }

  for (const key of THEME_KEYS) {
    const value = normalizeRgbChannels(theme[key]);
    if (value) rootLines.push(`--${key}:${value};`);
  }

  const primary = parseRgbChannels(theme.primary);
  const accent = parseRgbChannels(theme.accent) ?? primary;

  if (primary && accent) {
    const darkPrimary = darkModeBrandLift(primary);
    const darkAccent = darkModeBrandLift(accent);

    const lightBackgrounds: readonly Rgb[] = [
      parseRgbChannels(theme.bg) ?? preset.light.bg,
      parseRgbChannels(theme.surface) ?? preset.light.surface,
    ];
    const darkBackgrounds: readonly Rgb[] = [preset.dark.bg, preset.dark.surface];

    const lightReadable = readablePrimaryOklch(
      primary,
      withPrimaryTints(lightBackgrounds, primary),
      "darker",
      preset.light.foreground,
    );
    const darkReadable = readablePrimaryOklch(
      darkPrimary,
      withPrimaryTints(darkBackgrounds, darkPrimary),
      "lighter",
      preset.dark.foreground,
    );

    const primaryOklch = rgbToOklch(primary);
    const accentOklch = rgbToOklch(accent);
    const darkPrimaryOklch = rgbToOklch(darkPrimary);
    const darkAccentOklch = rgbToOklch(darkAccent);

    rootLines.push(
      `--primary-readable:${rgbChannels(lightReadable)};`,
      `--primary-on-photo:${rgbChannels(
        readablePrimaryOklch(
          primary,
          withPrimaryTints([PHOTO_PANEL.light], primary),
          "darker",
          preset.light.foreground,
        ),
      )};`,
      `--primary-strong:${rgbChannels(primaryStrongOklch(primary))};`,
      `--primary-foreground:${rgbChannels(primaryForeground(primary))};`,
      `--primary-oklch:${formatOklch({ ...primaryOklch, c: Math.min(0.32, primaryOklch.c * 1.06) })};`,
      `--accent-oklch:${formatOklch({ ...accentOklch, c: Math.min(0.32, accentOklch.c * 1.06) })};`,
    );

    darkLines.push(
      `--primary:${rgbChannels(darkPrimary)};`,
      `--accent:${rgbChannels(darkAccent)};`,
      `--primary-readable:${rgbChannels(darkReadable)};`,
      `--primary-on-photo:${rgbChannels(
        readablePrimaryOklch(
          darkPrimary,
          withPrimaryTints([PHOTO_PANEL.dark], darkPrimary),
          "lighter",
          preset.dark.foreground,
        ),
      )};`,
      `--primary-strong:${rgbChannels(primaryStrongOklch(darkPrimary))};`,
      `--primary-foreground:${rgbChannels(primaryForeground(darkPrimary))};`,
      `--primary-oklch:${formatOklch({ ...darkPrimaryOklch, c: Math.min(0.3, darkPrimaryOklch.c * 1.05) })};`,
      `--accent-oklch:${formatOklch({ ...darkAccentOklch, c: Math.min(0.3, darkAccentOklch.c * 1.05) })};`,
    );
  }

  if (rootLines.length === 0 && darkLines.length === 0) return null;
  const rootRule = rootLines.length > 0 ? `:root{${rootLines.join("")}}` : "";
  const darkRule = darkLines.length > 0 ? `.dark{${darkLines.join("")}}` : "";
  return `${rootRule}${darkRule}`;
}

/** Hex warna utama tersimpan, atau bawaan preset/template. */
export function themePrimaryHex(
  theme: ThemeTokens | null | undefined,
): string {
  if (theme?.primary) {
    const normalized = normalizeRgbChannels(theme.primary);
    if (normalized) return rgbChannelsToHex(normalized);
  }
  const preset = getThemePreset(resolveThemePreset(theme));
  return preset.recommendedPrimary || DEFAULT_THEME_HEX.primary;
}

/**
 * Warna bilah browser/status = latar aplikasi (pola tepi menyatu: bar menyatu dengan
 * konten), mengikuti preset aktif maupun override manual.
 */
export function themeBackgroundHex(theme: ThemeTokens | null | undefined): {
  light: string;
  dark: string;
} {
  const preset = getThemePreset(resolveThemePreset(theme));
  const customBg = normalizeRgbChannels(theme?.bg);
  return {
    light: customBg ? rgbChannelsToHex(customBg) : rgbChannelsToHex(rgbChannels(preset.light.bg)),
    dark: rgbChannelsToHex(rgbChannels(preset.dark.bg)),
  };
}

/** "#D9362A" -> "217 54 42" (channel RGB untuk CSS var). null bila tak valid. */
export function hexToRgbChannels(hex: string): string | null {
  const parsed = parseHexRgb(hex);
  return parsed ? rgbChannels(parsed) : null;
}

/** "217 54 42" -> "#d9362a" (untuk input color di form Setting). */
export function rgbChannelsToHex(channels: string): string {
  const [r, g, b] = channels.trim().split(/\s+/).map((n) => Number(n));
  const to2 = (n: number) => Math.max(0, Math.min(255, n | 0)).toString(16).padStart(2, "0");
  return `#${to2(r ?? 0)}${to2(g ?? 0)}${to2(b ?? 0)}`;
}
