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
  /** Kaca cair bening untuk chrome mengambang (Dynamic Island, Tab Bar, Orb +). */
  glassBg: string;
  /** Kaca tebal jernih untuk Modal, Sheet, dan Expanded Dynamic Island. */
  glassBgStrong: string;
  /** Permukaan kartu kaca arsitektural (`.glass-card`). */
  glassCardBg: string;
  /** Tepi spekular Fresnel pada `.glass-card`. */
  glassCardBorder: string;
  /** Tepi spekular Fresnel pada chrome kaca bening. */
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
 * Seluruh 5 preset tema dibangun 100% di atas material Liquid Glass jernih
 * (bukan kaca susu pekat atau kotak datar lama), masing-masing membawa rona
 * atmosfer, pantulan tepi Fresnel, dan sudut konsentris khasnya sendiri.
 */
export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: "liquid-spatial",
    label: "Liquid Spatial",
    badge: "Bawaan",
    description: "Kaca kristal bening netral dengan tepi Fresnel tajam dan sudut konsentris khas iOS 26.",
    recommendedPrimary: "#e60023",
    recommendedAccent: "#ff3b5c",
    radius: {
      ios: "1.25rem",
      iosLg: "1.75rem",
      card: "1.375rem",
      pin: "1rem",
    },
    grainOpacity: "0.14",
    light: {
      bg: [242, 242, 247],
      surface: [255, 255, 255],
      surface2: [233, 233, 238],
      surfaceElevated: [255, 255, 255],
      border: [232, 232, 237],
      foreground: [28, 28, 30],
      muted: [104, 104, 110],
      glassBg: "255 255 255 / 0.16",
      glassBgStrong: "255 255 255 / 0.44",
      glassCardBg: "255 255 255 / 0.84",
      glassCardBorder: "255 255 255 / 0.88",
      glassBorder: "255 255 255 / 0.68",
      elevationSoft:
        "0 1px 2px rgb(16 16 20 / 0.03), 0 8px 24px -10px rgb(16 16 20 / 0.06)",
      elevationRaised:
        "0 2px 5px rgb(16 16 20 / 0.05), 0 14px 34px -10px rgb(16 16 20 / 0.11)",
    },
    dark: {
      bg: [10, 10, 12],
      surface: [28, 28, 30],
      surface2: [44, 44, 46],
      surfaceElevated: [50, 50, 54],
      border: [56, 56, 60],
      foreground: [245, 245, 247],
      muted: [174, 174, 178],
      glassBg: "18 20 28 / 0.3",
      glassBgStrong: "18 20 28 / 0.52",
      glassCardBg: "26 28 36 / 0.84",
      glassCardBorder: "255 255 255 / 0.14",
      glassBorder: "255 255 255 / 0.22",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.06), 0 1px 2px rgb(0 0 0 / 0.32), 0 8px 24px -10px rgb(0 0 0 / 0.52)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.08), 0 2px 5px rgb(0 0 0 / 0.38), 0 16px 36px -10px rgb(0 0 0 / 0.62)",
    },
  },
  {
    id: "editorial-paper",
    label: "Editorial Glass",
    badge: "Majalah",
    description: "Liquid Glass bernuansa sampanye hangat dengan kartu gading jernih yang tenang di mata.",
    recommendedPrimary: "#9a4e24",
    recommendedAccent: "#c26d38",
    radius: {
      ios: "1.125rem",
      iosLg: "1.5rem",
      card: "1.25rem",
      pin: "0.9375rem",
    },
    grainOpacity: "0.16",
    light: {
      bg: [247, 244, 237],
      surface: [255, 253, 249],
      surface2: [238, 233, 223],
      surfaceElevated: [255, 254, 251],
      border: [224, 217, 204],
      foreground: [28, 25, 22],
      muted: [101, 94, 86],
      glassBg: "255 250 242 / 0.22",
      glassBgStrong: "255 251 244 / 0.48",
      glassCardBg: "255 253 248 / 0.84",
      glassCardBorder: "255 252 246 / 0.88",
      glassBorder: "255 252 246 / 0.74",
      elevationSoft:
        "0 1px 2px rgb(36 28 18 / 0.04), 0 8px 22px -10px rgb(36 28 18 / 0.07)",
      elevationRaised:
        "0 2px 6px rgb(36 28 18 / 0.06), 0 14px 32px -12px rgb(36 28 18 / 0.11)",
    },
    dark: {
      bg: [18, 16, 14],
      surface: [29, 26, 23],
      surface2: [43, 39, 34],
      surfaceElevated: [52, 47, 41],
      border: [64, 58, 51],
      foreground: [244, 239, 231],
      muted: [179, 171, 160],
      glassBg: "28 24 20 / 0.34",
      glassBgStrong: "28 24 20 / 0.56",
      glassCardBg: "32 28 24 / 0.84",
      glassCardBorder: "255 246 232 / 0.14",
      glassBorder: "255 246 232 / 0.22",
      elevationSoft:
        "inset 0 1px 0 rgb(255 248 236 / 0.06), 0 1px 2px rgb(0 0 0 / 0.35), 0 8px 24px -10px rgb(0 0 0 / 0.54)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 248 236 / 0.08), 0 2px 6px rgb(0 0 0 / 0.42), 0 16px 36px -10px rgb(0 0 0 / 0.64)",
    },
  },
  {
    id: "midnight-botanical",
    label: "Midnight Botanical",
    badge: "OLED",
    description: "Liquid Glass embun sejuk di mode terang dan kaca gelap AMOLED pekat beraksen organik.",
    recommendedPrimary: "#0f766e",
    recommendedAccent: "#10b981",
    radius: {
      ios: "1.375rem",
      iosLg: "1.875rem",
      card: "1.5rem",
      pin: "1.125rem",
    },
    grainOpacity: "0.15",
    light: {
      bg: [240, 245, 242],
      surface: [255, 255, 255],
      surface2: [226, 235, 229],
      surfaceElevated: [255, 255, 255],
      border: [215, 227, 219],
      foreground: [18, 27, 22],
      muted: [84, 99, 90],
      glassBg: "244 252 247 / 0.2",
      glassBgStrong: "246 253 249 / 0.46",
      glassCardBg: "250 255 252 / 0.84",
      glassCardBorder: "255 255 255 / 0.88",
      glassBorder: "255 255 255 / 0.72",
      elevationSoft:
        "0 1px 2px rgb(12 28 20 / 0.03), 0 8px 24px -10px rgb(12 28 20 / 0.07)",
      elevationRaised:
        "0 2px 5px rgb(12 28 20 / 0.05), 0 16px 36px -10px rgb(12 28 20 / 0.12)",
    },
    dark: {
      bg: [2, 4, 3],
      surface: [14, 19, 16],
      surface2: [24, 32, 27],
      surfaceElevated: [32, 42, 36],
      border: [42, 56, 48],
      foreground: [238, 245, 240],
      muted: [162, 178, 168],
      glassBg: "10 18 14 / 0.34",
      glassBgStrong: "10 18 14 / 0.56",
      glassCardBg: "14 22 18 / 0.84",
      glassCardBorder: "205 255 228 / 0.14",
      glassBorder: "205 255 228 / 0.21",
      elevationSoft:
        "inset 0 1px 0 rgb(220 255 235 / 0.07), 0 1px 2px rgb(0 0 0 / 0.5), 0 10px 26px -10px rgb(0 0 0 / 0.72)",
      elevationRaised:
        "inset 0 1px 0 rgb(220 255 235 / 0.09), 0 2px 6px rgb(0 0 0 / 0.55), 0 18px 40px -10px rgb(0 0 0 / 0.8)",
    },
  },
  {
    id: "studio-bento",
    label: "Studio Neo-Bento",
    badge: "Modern Tech",
    description: "Liquid Glass slate kosmik presisi tinggi dengan bingkai kaca modular bergaya studio produk.",
    recommendedPrimary: "#4f46e5",
    recommendedAccent: "#06b6d4",
    radius: {
      ios: "1.125rem",
      iosLg: "1.5rem",
      card: "1.25rem",
      pin: "0.9375rem",
    },
    grainOpacity: "0.12",
    light: {
      bg: [245, 247, 251],
      surface: [255, 255, 255],
      surface2: [233, 238, 246],
      surfaceElevated: [255, 255, 255],
      border: [222, 229, 240],
      foreground: [15, 23, 42],
      muted: [88, 100, 119],
      glassBg: "248 251 255 / 0.2",
      glassBgStrong: "250 252 255 / 0.46",
      glassCardBg: "252 254 255 / 0.84",
      glassCardBorder: "255 255 255 / 0.9",
      glassBorder: "255 255 255 / 0.74",
      elevationSoft:
        "0 1px 2px rgb(15 23 42 / 0.04), 0 8px 22px -10px rgb(15 23 42 / 0.07)",
      elevationRaised:
        "0 2px 6px rgb(15 23 42 / 0.06), 0 16px 34px -12px rgb(15 23 42 / 0.13)",
    },
    dark: {
      bg: [9, 13, 22],
      surface: [17, 24, 39],
      surface2: [30, 41, 59],
      surfaceElevated: [38, 51, 73],
      border: [48, 62, 86],
      foreground: [241, 245, 249],
      muted: [160, 173, 192],
      glassBg: "12 20 34 / 0.34",
      glassBgStrong: "12 20 34 / 0.56",
      glassCardBg: "18 26 42 / 0.84",
      glassCardBorder: "216 232 255 / 0.14",
      glassBorder: "216 232 255 / 0.22",
      elevationSoft:
        "inset 0 1px 0 rgb(226 232 240 / 0.07), 0 1px 3px rgb(0 0 0 / 0.4), 0 10px 26px -10px rgb(0 0 0 / 0.6)",
      elevationRaised:
        "inset 0 1px 0 rgb(226 232 240 / 0.09), 0 2px 6px rgb(0 0 0 / 0.45), 0 18px 38px -10px rgb(0 0 0 / 0.7)",
    },
  },
  {
    id: "tactile-zine",
    label: "Tactile Glass",
    badge: "Kreatif",
    description: "Liquid Glass galeri kreatif dengan tepi spekular tegas, rona studio hangat, dan kedalaman taktil.",
    recommendedPrimary: "#dc2626",
    recommendedAccent: "#f59e0b",
    radius: {
      ios: "1rem",
      iosLg: "1.375rem",
      card: "1.125rem",
      pin: "0.875rem",
    },
    grainOpacity: "0.16",
    light: {
      bg: [251, 249, 242],
      surface: [255, 255, 255],
      surface2: [240, 236, 225],
      surfaceElevated: [255, 255, 255],
      border: [218, 212, 198],
      foreground: [20, 20, 22],
      muted: [88, 88, 94],
      glassBg: "255 252 244 / 0.24",
      glassBgStrong: "255 253 247 / 0.5",
      glassCardBg: "255 254 250 / 0.86",
      glassCardBorder: "255 255 255 / 0.9",
      glassBorder: "255 255 255 / 0.76",
      elevationSoft:
        "0 1px 2px rgb(20 20 22 / 0.05), 0 10px 24px -10px rgb(20 20 22 / 0.1)",
      elevationRaised:
        "0 2px 6px rgb(20 20 22 / 0.07), 0 16px 34px -12px rgb(20 20 22 / 0.15)",
    },
    dark: {
      bg: [14, 14, 16],
      surface: [25, 25, 29],
      surface2: [39, 39, 45],
      surfaceElevated: [48, 48, 56],
      border: [68, 68, 78],
      foreground: [250, 250, 250],
      muted: [176, 176, 184],
      glassBg: "22 22 28 / 0.34",
      glassBgStrong: "22 22 28 / 0.56",
      glassCardBg: "28 28 34 / 0.86",
      glassCardBorder: "255 255 255 / 0.16",
      glassBorder: "255 255 255 / 0.24",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.07), 0 2px 4px rgb(0 0 0 / 0.45), 0 10px 26px -10px rgb(0 0 0 / 0.6)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.1), 0 3px 8px rgb(0 0 0 / 0.55), 0 18px 38px -10px rgb(0 0 0 / 0.7)",
    },
  },
] as const;

const PRESET_MAP = new Map<ThemePresetId, ThemePresetDefinition>(
  THEME_PRESETS.map((preset) => [preset.id, preset]),
);

/** Nilai bawaan tema dalam hex untuk konteks non-CSS (OG, ikon PWA, manifest). */
export const DEFAULT_THEME_HEX = {
  primary: "#e60023",
  lightBackground: "#f2f2f7",
  darkBackground: "#0a0a0c",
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
