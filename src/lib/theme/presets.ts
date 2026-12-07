import type { ThemeTokens } from "@/lib/types/database";
import type { Rgb } from "@/lib/utils/color";

export const THEME_PRESET_IDS = [
  "liquid-spatial",
  "editorial-paper",
  "midnight-botanical",
  "studio-bento",
  "tactile-zine",
] as const;

export type ThemePresetId = (typeof THEME_PRESET_IDS)[number];

export const DEFAULT_THEME_PRESET: ThemePresetId = "liquid-spatial";

export interface ModeSurfaceTokens {
  bg: Rgb;
  surface: Rgb;
  surface2: Rgb;
  surfaceElevated: Rgb;
  border: Rgb;
  foreground: Rgb;
  muted: Rgb;
  /** Tiga kutub cahaya aurora organik GLSL di balik kaca bening agar refraksi hidup. */
  canvasGlowA: Rgb;
  canvasGlowB: Rgb;
  canvasGlowC: Rgb;
  /** Kaca bening murni (<= 3%) untuk chrome mengambang (Kapsul Atas, Tab Bar, Orb +). */
  glassBg: string;
  /** Kaca kristal jernih terangkat untuk Sheet/Popover/Overlay (bebas putih susu). */
  glassBgStrong: string;
  /** Panel kaca bening tembus pandang (<= 5%) untuk kartu konten (`.glass-card`). */
  glassCardBg: string;
  /** Cekungan kaca bening lembut di dalam kartu (`.glass-well`, input, track). */
  glassWellBg: string;
  /** Kedalaman tepi optik ultra-halus (BUKAN garis kotak hitam 1px). */
  glassEdgeDark: string;
  /** Kilau spekular tipis pada tepi `.glass-card`. */
  glassCardBorder: string;
  /** Kilau spekular tipis pada tepi chrome kaca bening. */
  glassBorder: string;
  elevationSoft: string;
  elevationRaised: string;
}

export interface ThemePresetDefinition {
  id: ThemePresetId;
  label: string;
  badge: string;
  description: string;
  recommendedPrimary: string;
  recommendedAccent: string;
  radius: {
    ios: string;
    iosLg: string;
    card: string;
    pin: string;
  };
  grainOpacity: string;
  light: ModeSurfaceTokens;
  dark: ModeSurfaceTokens;
}

/**
 * Seluruh 5 preset tema dibangun 100% di atas Liquid Glass bening sejati
 * (0%–5% isi, tanpa cat putih susu, tanpa garis kotak/grid) di atas dinding
 * aurora sutra GLSL WebGL2 yang hidup dengan jaminan kontras WCAG 2.2 AA & APCA.
 */
export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: "liquid-spatial",
    label: "Liquid Spatial",
    badge: "Bawaan",
    description:
      "Kaca kristal bening tembus pandang di atas sutra cahaya prismatik dengan pembiasan optik Liquid Glass.",
    recommendedPrimary: "#e60023",
    recommendedAccent: "#ff3b5c",
    radius: {
      ios: "1.25rem",
      iosLg: "1.75rem",
      card: "1.5rem",
      pin: "1.125rem",
    },
    grainOpacity: "0.12",
    light: {
      bg: [222, 232, 248],
      surface: [238, 244, 253],
      surface2: [204, 217, 238],
      surfaceElevated: [244, 249, 255],
      border: [192, 206, 228],
      foreground: [11, 15, 26],
      muted: [50, 59, 78],
      canvasGlowA: [56, 189, 248],
      canvasGlowB: [129, 140, 248],
      canvasGlowC: [244, 114, 182],
      glassBg: "255 255 255 / 0.01",
      glassBgStrong: "255 255 255 / 0.05",
      glassCardBg: "255 255 255 / 0.015",
      glassWellBg: "15 23 42 / 0.026",
      glassEdgeDark: "15 23 42 / 0.04",
      glassCardBorder: "255 255 255 / 0.62",
      glassBorder: "255 255 255 / 0.74",
      elevationSoft:
        "0 2px 6px rgb(15 23 42 / 0.03), 0 12px 32px -14px rgb(15 23 42 / 0.11)",
      elevationRaised:
        "0 4px 12px rgb(15 23 42 / 0.05), 0 20px 44px -14px rgb(15 23 42 / 0.16)",
    },
    dark: {
      bg: [6, 9, 18],
      surface: [14, 20, 34],
      surface2: [24, 32, 52],
      surfaceElevated: [28, 37, 58],
      border: [46, 58, 84],
      foreground: [246, 249, 255],
      muted: [182, 194, 216],
      canvasGlowA: [56, 189, 248],
      canvasGlowB: [99, 102, 241],
      canvasGlowC: [236, 72, 153],
      glassBg: "255 255 255 / 0.01",
      glassBgStrong: "10 14 26 / 0.16",
      glassCardBg: "255 255 255 / 0.02",
      glassWellBg: "255 255 255 / 0.032",
      glassEdgeDark: "0 0 0 / 0.24",
      glassCardBorder: "224 238 255 / 0.16",
      glassBorder: "224 238 255 / 0.24",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.12), 0 14px 34px -14px rgb(0 0 0 / 0.5)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.16), 0 22px 48px -12px rgb(0 0 0 / 0.62)",
    },
  },
  {
    id: "editorial-paper",
    label: "Editorial Glass",
    badge: "Majalah",
    description:
      "Kaca bening bernuansa sampanye jernih di atas aliran cahaya studio hangat yang lembut di mata.",
    recommendedPrimary: "#9a4e24",
    recommendedAccent: "#c26d38",
    radius: {
      ios: "1.125rem",
      iosLg: "1.5rem",
      card: "1.375rem",
      pin: "1rem",
    },
    grainOpacity: "0.14",
    light: {
      bg: [238, 229, 214],
      surface: [248, 243, 234],
      surface2: [222, 211, 194],
      surfaceElevated: [252, 248, 241],
      border: [204, 192, 174],
      foreground: [20, 16, 12],
      muted: [66, 57, 48],
      canvasGlowA: [251, 191, 36],
      canvasGlowB: [249, 115, 22],
      canvasGlowC: [244, 114, 182],
      glassBg: "255 252 246 / 0.012",
      glassBgStrong: "255 252 246 / 0.06",
      glassCardBg: "255 252 246 / 0.02",
      glassWellBg: "36 24 12 / 0.028",
      glassEdgeDark: "36 24 12 / 0.04",
      glassCardBorder: "255 253 248 / 0.64",
      glassBorder: "255 253 248 / 0.76",
      elevationSoft:
        "0 2px 6px rgb(36 24 12 / 0.04), 0 12px 30px -14px rgb(36 24 12 / 0.11)",
      elevationRaised:
        "0 4px 12px rgb(36 24 12 / 0.06), 0 20px 42px -14px rgb(36 24 12 / 0.16)",
    },
    dark: {
      bg: [13, 11, 9],
      surface: [24, 21, 18],
      surface2: [36, 31, 26],
      surfaceElevated: [44, 38, 32],
      border: [64, 56, 48],
      foreground: [248, 243, 236],
      muted: [190, 180, 168],
      canvasGlowA: [217, 119, 6],
      canvasGlowB: [180, 83, 9],
      canvasGlowC: [245, 158, 11],
      glassBg: "255 248 236 / 0.01",
      glassBgStrong: "22 18 14 / 0.18",
      glassCardBg: "255 248 236 / 0.02",
      glassWellBg: "255 248 236 / 0.032",
      glassEdgeDark: "0 0 0 / 0.24",
      glassCardBorder: "255 244 224 / 0.16",
      glassBorder: "255 244 224 / 0.24",
      elevationSoft:
        "inset 0 1px 0 rgb(255 248 236 / 0.12), 0 14px 34px -14px rgb(0 0 0 / 0.52)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 248 236 / 0.16), 0 22px 46px -12px rgb(0 0 0 / 0.64)",
    },
  },
  {
    id: "midnight-botanical",
    label: "Midnight Botanical",
    badge: "OLED",
    description:
      "Kaca embun zamrud bening di mode terang dan kaca obsidian AMOLED beraksen bioluminesen.",
    recommendedPrimary: "#0f766e",
    recommendedAccent: "#10b981",
    radius: {
      ios: "1.375rem",
      iosLg: "1.875rem",
      card: "1.5rem",
      pin: "1.125rem",
    },
    grainOpacity: "0.13",
    light: {
      bg: [218, 238, 230],
      surface: [236, 248, 243],
      surface2: [198, 224, 213],
      surfaceElevated: [244, 252, 249],
      border: [180, 208, 196],
      foreground: [10, 22, 16],
      muted: [44, 65, 54],
      canvasGlowA: [16, 185, 129],
      canvasGlowB: [6, 182, 212],
      canvasGlowC: [56, 189, 248],
      glassBg: "245 255 250 / 0.01",
      glassBgStrong: "245 255 250 / 0.05",
      glassCardBg: "250 255 252 / 0.015",
      glassWellBg: "10 30 20 / 0.028",
      glassEdgeDark: "10 30 20 / 0.04",
      glassCardBorder: "255 255 255 / 0.64",
      glassBorder: "255 255 255 / 0.76",
      elevationSoft:
        "0 2px 6px rgb(10 30 20 / 0.03), 0 12px 32px -14px rgb(10 30 20 / 0.11)",
      elevationRaised:
        "0 4px 12px rgb(10 30 20 / 0.05), 0 20px 44px -14px rgb(10 30 20 / 0.16)",
    },
    dark: {
      bg: [3, 9, 7],
      surface: [10, 20, 16],
      surface2: [18, 32, 26],
      surfaceElevated: [24, 40, 33],
      border: [38, 60, 50],
      foreground: [240, 250, 244],
      muted: [170, 194, 182],
      canvasGlowA: [16, 185, 129],
      canvasGlowB: [20, 184, 166],
      canvasGlowC: [6, 182, 212],
      glassBg: "215 255 235 / 0.01",
      glassBgStrong: "8 18 14 / 0.18",
      glassCardBg: "215 255 235 / 0.02",
      glassWellBg: "215 255 235 / 0.032",
      glassEdgeDark: "0 0 0 / 0.24",
      glassCardBorder: "205 255 228 / 0.16",
      glassBorder: "205 255 228 / 0.24",
      elevationSoft:
        "inset 0 1px 0 rgb(220 255 235 / 0.12), 0 14px 36px -14px rgb(0 0 0 / 0.6)",
      elevationRaised:
        "inset 0 1px 0 rgb(220 255 235 / 0.16), 0 22px 48px -12px rgb(0 0 0 / 0.72)",
    },
  },
  {
    id: "studio-bento",
    label: "Studio Neo-Bento",
    badge: "Modern Tech",
    description:
      "Kaca kristal safir-kosmik bening berpresisi tinggi dengan bias cahaya cyan & indigo.",
    recommendedPrimary: "#4f46e5",
    recommendedAccent: "#06b6d4",
    radius: {
      ios: "1.125rem",
      iosLg: "1.5rem",
      card: "1.375rem",
      pin: "1rem",
    },
    grainOpacity: "0.1",
    light: {
      bg: [220, 230, 250],
      surface: [238, 244, 254],
      surface2: [202, 214, 240],
      surfaceElevated: [244, 248, 255],
      border: [186, 200, 230],
      foreground: [10, 16, 34],
      muted: [48, 59, 84],
      canvasGlowA: [99, 102, 241],
      canvasGlowB: [6, 182, 212],
      canvasGlowC: [59, 130, 246],
      glassBg: "248 251 255 / 0.01",
      glassBgStrong: "248 251 255 / 0.05",
      glassCardBg: "252 254 255 / 0.015",
      glassWellBg: "15 23 42 / 0.028",
      glassEdgeDark: "15 23 42 / 0.04",
      glassCardBorder: "255 255 255 / 0.64",
      glassBorder: "255 255 255 / 0.76",
      elevationSoft:
        "0 2px 6px rgb(15 23 42 / 0.04), 0 12px 30px -14px rgb(15 23 42 / 0.12)",
      elevationRaised:
        "0 4px 12px rgb(15 23 42 / 0.06), 0 20px 44px -14px rgb(15 23 42 / 0.17)",
    },
    dark: {
      bg: [6, 10, 22],
      surface: [14, 21, 38],
      surface2: [24, 35, 58],
      surfaceElevated: [30, 44, 72],
      border: [46, 62, 92],
      foreground: [242, 247, 255],
      muted: [172, 187, 214],
      canvasGlowA: [99, 102, 241],
      canvasGlowB: [6, 182, 212],
      canvasGlowC: [59, 130, 246],
      glassBg: "216 232 255 / 0.01",
      glassBgStrong: "10 18 34 / 0.18",
      glassCardBg: "216 232 255 / 0.02",
      glassWellBg: "216 232 255 / 0.032",
      glassEdgeDark: "0 0 0 / 0.24",
      glassCardBorder: "216 232 255 / 0.17",
      glassBorder: "216 232 255 / 0.26",
      elevationSoft:
        "inset 0 1px 0 rgb(226 232 240 / 0.12), 0 14px 36px -14px rgb(0 0 0 / 0.56)",
      elevationRaised:
        "inset 0 1px 0 rgb(226 232 240 / 0.16), 0 22px 48px -12px rgb(0 0 0 / 0.68)",
    },
  },
  {
    id: "tactile-zine",
    label: "Tactile Glass",
    badge: "Kreatif",
    description:
      "Kaca kristal galeri kreatif jernih dengan sorotan cahaya amber, rose, dan violet yang mengalir.",
    recommendedPrimary: "#dc2626",
    recommendedAccent: "#f59e0b",
    radius: {
      ios: "1.125rem",
      iosLg: "1.5rem",
      card: "1.375rem",
      pin: "1rem",
    },
    grainOpacity: "0.14",
    light: {
      bg: [240, 232, 220],
      surface: [250, 245, 238],
      surface2: [224, 214, 200],
      surfaceElevated: [253, 249, 244],
      border: [204, 192, 176],
      foreground: [16, 16, 20],
      muted: [62, 58, 52],
      canvasGlowA: [244, 63, 94],
      canvasGlowB: [245, 158, 11],
      canvasGlowC: [168, 85, 247],
      glassBg: "255 252 246 / 0.012",
      glassBgStrong: "255 252 246 / 0.06",
      glassCardBg: "255 254 250 / 0.02",
      glassWellBg: "24 20 16 / 0.028",
      glassEdgeDark: "24 20 16 / 0.04",
      glassCardBorder: "255 255 255 / 0.64",
      glassBorder: "255 255 255 / 0.76",
      elevationSoft:
        "0 2px 6px rgb(20 20 22 / 0.04), 0 12px 30px -14px rgb(20 20 22 / 0.12)",
      elevationRaised:
        "0 4px 12px rgb(20 20 22 / 0.06), 0 20px 42px -14px rgb(20 20 22 / 0.17)",
    },
    dark: {
      bg: [11, 11, 16],
      surface: [22, 22, 30],
      surface2: [34, 34, 46],
      surfaceElevated: [42, 42, 56],
      border: [64, 64, 82],
      foreground: [250, 250, 252],
      muted: [184, 184, 198],
      canvasGlowA: [244, 63, 94],
      canvasGlowB: [245, 158, 11],
      canvasGlowC: [168, 85, 247],
      glassBg: "255 255 255 / 0.01",
      glassBgStrong: "20 20 28 / 0.18",
      glassCardBg: "255 255 255 / 0.02",
      glassWellBg: "255 255 255 / 0.032",
      glassEdgeDark: "0 0 0 / 0.24",
      glassCardBorder: "255 255 255 / 0.16",
      glassBorder: "255 255 255 / 0.24",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.12), 0 14px 34px -14px rgb(0 0 0 / 0.56)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.16), 0 22px 48px -12px rgb(0 0 0 / 0.68)",
    },
  },
] as const;

const PRESET_MAP = new Map<ThemePresetId, ThemePresetDefinition>(
  THEME_PRESETS.map((preset) => [preset.id, preset]),
);

/** Nilai bawaan tema dalam hex untuk konteks non-CSS (OG, ikon PWA, manifest). */
export const DEFAULT_THEME_HEX = {
  primary: "#e60023",
  lightBackground: "#dee8f8",
  darkBackground: "#060912",
} as const;

export function isThemePresetId(value: unknown): value is ThemePresetId {
  return typeof value === "string" && PRESET_MAP.has(value as ThemePresetId);
}

export function resolveThemePreset(
  theme: ThemeTokens | null | undefined,
): ThemePresetId {
  const raw = theme?.preset;
  return isThemePresetId(raw) ? raw : DEFAULT_THEME_PRESET;
}

export function getThemePreset(
  id: ThemePresetId | string | null | undefined,
): ThemePresetDefinition {
  if (isThemePresetId(id)) return PRESET_MAP.get(id)!;
  return PRESET_MAP.get(DEFAULT_THEME_PRESET)!;
}
