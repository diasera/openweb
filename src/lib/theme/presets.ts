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
  glassBg: string;
  glassBgStrong: string;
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

export const THEME_PRESETS: readonly ThemePresetDefinition[] = [
  {
    id: "liquid-spatial",
    label: "Liquid Spatial",
    badge: "Bawaan",
    description: "Kaca spekular berlapis, sudut konsentris lembut, dan kontras bersih ala iOS 26.",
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
      glassBg: "255 255 255 / 0.72",
      glassBgStrong: "255 255 255 / 0.86",
      glassBorder: "255 255 255 / 0.7",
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
      glassBg: "24 24 27 / 0.66",
      glassBgStrong: "24 24 27 / 0.86",
      glassBorder: "255 255 255 / 0.12",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.05), 0 1px 2px rgb(0 0 0 / 0.3), 0 8px 24px -10px rgb(0 0 0 / 0.5)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.07), 0 2px 5px rgb(0 0 0 / 0.35), 0 16px 36px -10px rgb(0 0 0 / 0.6)",
    },
  },
  {
    id: "editorial-paper",
    label: "Editorial Paper",
    badge: "Majalah",
    description: "Kertas gading hangat, garis tepi cetak tipis, dan nuansa jurnal yang tenang di mata.",
    recommendedPrimary: "#9a4e24",
    recommendedAccent: "#c26d38",
    radius: {
      ios: "0.9375rem",
      iosLg: "1.375rem",
      card: "1.0625rem",
      pin: "0.8125rem",
    },
    grainOpacity: "0.18",
    light: {
      bg: [247, 244, 237],
      surface: [255, 253, 249],
      surface2: [238, 233, 223],
      surfaceElevated: [255, 254, 251],
      border: [219, 212, 199],
      foreground: [28, 25, 22],
      muted: [101, 94, 86],
      glassBg: "252 249 243 / 0.78",
      glassBgStrong: "252 249 243 / 0.9",
      glassBorder: "255 255 255 / 0.72",
      elevationSoft:
        "0 1px 2px rgb(36 28 18 / 0.04), 0 6px 18px -10px rgb(36 28 18 / 0.06)",
      elevationRaised:
        "0 2px 6px rgb(36 28 18 / 0.06), 0 14px 28px -12px rgb(36 28 18 / 0.1)",
    },
    dark: {
      bg: [18, 16, 14],
      surface: [29, 26, 23],
      surface2: [43, 39, 34],
      surfaceElevated: [52, 47, 41],
      border: [64, 58, 51],
      foreground: [244, 239, 231],
      muted: [179, 171, 160],
      glassBg: "28 25 22 / 0.72",
      glassBgStrong: "28 25 22 / 0.88",
      glassBorder: "255 248 236 / 0.12",
      elevationSoft:
        "inset 0 1px 0 rgb(255 248 236 / 0.05), 0 1px 2px rgb(0 0 0 / 0.35), 0 8px 22px -10px rgb(0 0 0 / 0.52)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 248 236 / 0.07), 0 2px 6px rgb(0 0 0 / 0.4), 0 16px 34px -10px rgb(0 0 0 / 0.62)",
    },
  },
  {
    id: "midnight-botanical",
    label: "Midnight Botanical",
    badge: "OLED",
    description: "Embun sejuk di mode terang dan hitam pekat AMOLED hemat baterai dengan aksen organik.",
    recommendedPrimary: "#0f766e",
    recommendedAccent: "#10b981",
    radius: {
      ios: "1.375rem",
      iosLg: "1.875rem",
      card: "1.5rem",
      pin: "1.125rem",
    },
    grainOpacity: "0.16",
    light: {
      bg: [240, 245, 242],
      surface: [255, 255, 255],
      surface2: [226, 235, 229],
      surfaceElevated: [255, 255, 255],
      border: [211, 223, 215],
      foreground: [18, 27, 22],
      muted: [84, 99, 90],
      glassBg: "248 252 249 / 0.74",
      glassBgStrong: "248 252 249 / 0.88",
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
      glassBg: "12 17 14 / 0.72",
      glassBgStrong: "12 17 14 / 0.9",
      glassBorder: "220 255 235 / 0.13",
      elevationSoft:
        "inset 0 1px 0 rgb(220 255 235 / 0.06), 0 1px 2px rgb(0 0 0 / 0.5), 0 10px 26px -10px rgb(0 0 0 / 0.72)",
      elevationRaised:
        "inset 0 1px 0 rgb(220 255 235 / 0.08), 0 2px 6px rgb(0 0 0 / 0.55), 0 18px 40px -10px rgb(0 0 0 / 0.8)",
    },
  },
  {
    id: "studio-bento",
    label: "Studio Neo-Bento",
    badge: "Modern Tech",
    description: "Slate kosmik presisi tinggi dengan kartu modular rapi ala studio produk digital.",
    recommendedPrimary: "#4f46e5",
    recommendedAccent: "#06b6d4",
    radius: {
      ios: "1rem",
      iosLg: "1.375rem",
      card: "1.125rem",
      pin: "0.875rem",
    },
    grainOpacity: "0.12",
    light: {
      bg: [245, 247, 251],
      surface: [255, 255, 255],
      surface2: [233, 238, 246],
      surfaceElevated: [255, 255, 255],
      border: [220, 227, 238],
      foreground: [15, 23, 42],
      muted: [88, 100, 119],
      glassBg: "255 255 255 / 0.75",
      glassBgStrong: "255 255 255 / 0.89",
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
      glassBg: "15 22 36 / 0.72",
      glassBgStrong: "15 22 36 / 0.89",
      glassBorder: "226 232 240 / 0.13",
      elevationSoft:
        "inset 0 1px 0 rgb(226 232 240 / 0.06), 0 1px 3px rgb(0 0 0 / 0.4), 0 10px 26px -10px rgb(0 0 0 / 0.6)",
      elevationRaised:
        "inset 0 1px 0 rgb(226 232 240 / 0.09), 0 2px 6px rgb(0 0 0 / 0.45), 0 18px 38px -10px rgb(0 0 0 / 0.7)",
    },
  },
  {
    id: "tactile-zine",
    label: "Tactile Zine",
    badge: "Kreatif",
    description: "Garis struktur tegas, sudut ringkas, dan bayangan geser taktil berkarakter studio seni.",
    recommendedPrimary: "#dc2626",
    recommendedAccent: "#f59e0b",
    radius: {
      ios: "0.75rem",
      iosLg: "1.125rem",
      card: "0.875rem",
      pin: "0.625rem",
    },
    grainOpacity: "0.18",
    light: {
      bg: [251, 249, 242],
      surface: [255, 255, 255],
      surface2: [240, 236, 225],
      surfaceElevated: [255, 255, 255],
      border: [194, 189, 176],
      foreground: [20, 20, 22],
      muted: [88, 88, 94],
      glassBg: "255 253 248 / 0.84",
      glassBgStrong: "255 253 248 / 0.94",
      glassBorder: "20 20 22 / 0.14",
      elevationSoft:
        "0 2px 0 rgb(20 20 22 / 0.09), 0 6px 16px -10px rgb(20 20 22 / 0.08)",
      elevationRaised:
        "0 3px 0 rgb(20 20 22 / 0.14), 0 12px 24px -12px rgb(20 20 22 / 0.12)",
    },
    dark: {
      bg: [14, 14, 16],
      surface: [25, 25, 29],
      surface2: [39, 39, 45],
      surfaceElevated: [48, 48, 56],
      border: [74, 74, 84],
      foreground: [250, 250, 250],
      muted: [176, 176, 184],
      glassBg: "24 24 28 / 0.8",
      glassBgStrong: "24 24 28 / 0.92",
      glassBorder: "255 255 255 / 0.16",
      elevationSoft:
        "inset 0 1px 0 rgb(255 255 255 / 0.07), 0 2px 0 rgb(0 0 0 / 0.55), 0 8px 20px -10px rgb(0 0 0 / 0.55)",
      elevationRaised:
        "inset 0 1px 0 rgb(255 255 255 / 0.1), 0 3px 0 rgb(0 0 0 / 0.65), 0 16px 32px -10px rgb(0 0 0 / 0.65)",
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
