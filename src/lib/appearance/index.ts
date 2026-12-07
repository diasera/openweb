import { useSyncExternalStore } from "react";
import { readStorage, STORAGE_KEYS, writeStorage } from "@/lib/utils/storage";

export type SpatialDepthMode = "4d" | "eco";

export interface AppearancePrefs {
  /** 0 = Ultra Bening, 50 = Seimbang, 100 = Pekat/Frosted (ala iOS 27 Liquid Glass Look). */
  glassLook: number;
  /** "4d" = panggung 3D/4D penuh, "eco" = hemat daya (jeda kanvas 3D ambien). */
  spatialMode: SpatialDepthMode;
}

export interface GlassLookTokens {
  /** Skala kejernihan untuk `--lg-transparency` (0.72..1.00). */
  transparencyScale: number;
  /** Blur adaptif kartu kaca (px). */
  cardBlurPx: number;
  /** Alpha isi kartu di mode terang. */
  cardAlphaLight: number;
  /** Alpha isi kartu di mode gelap. */
  cardAlphaDark: number;
}

export const DEFAULT_GLASS_LOOK = 12;
export const DEFAULT_APPEARANCE: AppearancePrefs = {
  glassLook: DEFAULT_GLASS_LOOK,
  spatialMode: "4d",
};

const APPEARANCE_EVENT = "openweb:appearance-updated";

export function clampGlassLook(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_GLASS_LOOK;
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function normalizeSpatialMode(raw: string | null | undefined): SpatialDepthMode {
  return raw === "eco" ? "eco" : "4d";
}

export function glassLookLabel(look: number): string {
  const n = clampGlassLook(look);
  if (n <= 25) return "Ultra Bening";
  if (n <= 70) return "Seimbang";
  return "Pekat";
}

/**
 * Menerjemahkan nilai slider 0..100 menjadi token optik Liquid Glass konsisten.
 * Di nilai bawaan (12), kaca tetap ultra-bening (0.015 light / 0.02 dark) tanpa cat susu;
 * menggeser ke kanan menambah difusi & kepekatan bertahap seperti iOS 27.
 */
export function computeGlassLookTokens(look: number): GlassLookTokens {
  const t = clampGlassLook(look) / 100;
  // Kurva lembut kuadratik pada alpha agar rentang 0..30 tetap kristal jernih
  const alphaCurve = Math.pow(t, 1.45);
  return {
    transparencyScale: Number((1 - t * 0.26).toFixed(3)),
    cardBlurPx: Number((4.5 + t * 9.5).toFixed(1)),
    cardAlphaLight: Number((0.012 + alphaCurve * 0.22).toFixed(4)),
    cardAlphaDark: Number((0.018 + alphaCurve * 0.2).toFixed(4)),
  };
}

let cachedSig = "";
let cachedPrefs: AppearancePrefs = DEFAULT_APPEARANCE;

export function readAppearancePrefs(): AppearancePrefs {
  if (typeof window === "undefined") return DEFAULT_APPEARANCE;
  const rawLook = readStorage(STORAGE_KEYS.glassLook);
  const rawSpatial = readStorage(STORAGE_KEYS.spatialMode);
  const sig = `${rawLook ?? ""}|${rawSpatial ?? ""}`;
  if (sig === cachedSig) return cachedPrefs;
  cachedSig = sig;
  const parsedLook = rawLook !== null ? Number(rawLook) : DEFAULT_GLASS_LOOK;
  cachedPrefs = {
    glassLook: clampGlassLook(parsedLook),
    spatialMode: normalizeSpatialMode(rawSpatial),
  };
  return cachedPrefs;
}

export function applyAppearanceToRoot(prefs: AppearancePrefs): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  const look = clampGlassLook(prefs.glassLook);
  const tokens = computeGlassLookTokens(look);
  root.dataset.glassLook = String(look);
  root.dataset.spatial = prefs.spatialMode;
  root.style.setProperty("--glass-look-blur", `${tokens.cardBlurPx}px`);
  root.style.setProperty("--glass-look-alpha-light", String(tokens.cardAlphaLight));
  root.style.setProperty("--glass-look-alpha-dark", String(tokens.cardAlphaDark));
  root.style.setProperty("--glass-look-scale", String(tokens.transparencyScale));
}

export function setGlassLookPref(look: number): void {
  const nextLook = clampGlassLook(look);
  writeStorage(STORAGE_KEYS.glassLook, String(nextLook));
  cachedSig = "";
  const prefs = readAppearancePrefs();
  applyAppearanceToRoot(prefs);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(APPEARANCE_EVENT));
  }
}

export function setSpatialModePref(mode: SpatialDepthMode): void {
  writeStorage(STORAGE_KEYS.spatialMode, mode);
  cachedSig = "";
  const prefs = readAppearancePrefs();
  applyAppearanceToRoot(prefs);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(APPEARANCE_EVENT));
  }
}

function subscribeAppearance(listener: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (event: StorageEvent) => {
    if (
      !event.key ||
      event.key === STORAGE_KEYS.glassLook ||
      event.key === STORAGE_KEYS.spatialMode
    ) {
      cachedSig = "";
      applyAppearanceToRoot(readAppearancePrefs());
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(APPEARANCE_EVENT, listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(APPEARANCE_EVENT, listener);
  };
}

/**
 * Hook reaktif preferensi Tampilan Kaca (iOS 27) & Kedalaman 4D lintas tab.
 */
export function useAppearancePrefs(): AppearancePrefs {
  return useSyncExternalStore(
    subscribeAppearance,
    readAppearancePrefs,
    () => DEFAULT_APPEARANCE,
  );
}
