import { Color } from "three";
import {
  observeDomThemeChanges,
  parseCssRgbTriplet,
  readDomThemePalette,
  rgbToCss,
  type DomThemePalette,
  type NormalizedRgb,
} from "@/lib/theme/dom-palette";

export type { NormalizedRgb };
export type ThemePalette3D = DomThemePalette;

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

export { parseCssRgbTriplet, rgbToCss };
export const readThemePalette3D = readDomThemePalette;
export const observeThemeChanges = observeDomThemeChanges;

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
