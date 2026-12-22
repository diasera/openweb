export interface AspectRatioLimits {
  min: number;
  max: number;
}

/** Hanya gambar yang dimuat secara lazy dapat memakai lebar slot aktual. */
export function responsiveImageSizes(fallback: string, preload: boolean): string {
  return preload ? fallback : `auto, ${fallback}`;
}

export const MEDIA_ASPECT_LIMITS = {
  /** Grid galeri masonry tetap memberi ruang untuk portrait 1:2 dan panorama 2:1. */
  card: { min: 0.5, max: 2 },
  /** Detail lebih longgar, tetapi metadata ekstrem tidak boleh memanjangkan DOM. */
  detail: { min: 0.25, max: 4 },
} as const satisfies Record<string, AspectRatioLimits>;

/** Rasio foto atau video di halaman detail; persegi bila dimensinya tidak diketahui. */
export function slideAspectRatio(slide: { width: number | null; height: number | null }): number {
  return mediaDisplayAspectRatio(slide.width, slide.height, 1, MEDIA_ASPECT_LIMITS.detail);
}

/** Beda bentuk yang layak mengubah tinggi panggung: 4:3 ke 3:2 tidak, lanskap ke potret iya. */
const STAGE_CHANGE_RATIO = 0.18;

/**
 * Rasio panggung untuk tiap foto sebuah pin. Foto yang bentuknya mirip sampul
 * (atau foto sebelumnya) memakai panggung yang sama, jadi isi halaman di
 * bawahnya tidak naik turun saat foto digeser.
 */
export function stageRatios(ratios: readonly number[]): number[] {
  const stages: number[] = [];
  for (const ratio of ratios) {
    const steady = [stages[0], stages.at(-1)].find(
      (stage) =>
        stage !== undefined &&
        1 - Math.min(stage, ratio) / Math.max(stage, ratio) <= STAGE_CHANGE_RATIO,
    );
    stages.push(steady ?? ratio);
  }
  return stages;
}

/**
 * Lebar foto di panggung halaman Pin. Angkanya mengikuti ruang di
 * pin/pin.module.css: foto dibatasi lebar layar atau tinggi panggung,
 * mana yang lebih dulu tercapai.
 */
export function pinPhotoSizes(ratio: number): string {
  const byHeight = (room: string) => `calc((100vh - ${room}) * ${Number(ratio.toFixed(3))})`;
  return `(max-width: 1023px) min(100vw, ${byHeight("9rem")}), min(calc(100vw - 30rem), ${byHeight("7rem")})`;
}

/**
 * Normalisasi metadata dimensi dari FormData, probe browser, atau database.
 * Kedua sisi wajib hadir sebagai integer positif agar metadata parsial tidak
 * pernah menjadi sumber rasio yang berbeda antara client dan server.
 */
export function normalizeMediaDimensions(
  width: unknown,
  height: unknown,
  maxDimension: number,
): { width: number; height: number } | null {
  const parseDimension = (value: unknown): number | null => {
    if (
      typeof value !== "number" &&
      (typeof value !== "string" || !/^\d+$/.test(value.trim()))
    ) {
      return null;
    }

    const parsed = typeof value === "number" ? value : Number(value.trim());
    return Number.isSafeInteger(parsed) && parsed >= 1 ? parsed : null;
  };

  if (!Number.isSafeInteger(maxDimension) || maxDimension < 1) return null;

  const normalizedWidth = parseDimension(width);
  const normalizedHeight = parseDimension(height);
  if (
    normalizedWidth === null ||
    normalizedHeight === null ||
    normalizedWidth > maxDimension ||
    normalizedHeight > maxDimension
  ) {
    return null;
  }

  return { width: normalizedWidth, height: normalizedHeight };
}

/**
 * Rasio tampilan defensif. Byte media tidak diubah; clamp hanya melindungi
 * layout dari metadata dimensi lama, rusak, atau dimanipulasi client.
 */
export function mediaDisplayAspectRatio(
  width: number | null,
  height: number | null,
  fallback: number,
  limits: AspectRatioLimits,
): number {
  if (
    width === null ||
    height === null ||
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return fallback;
  }
  return Math.min(limits.max, Math.max(limits.min, width / height));
}
