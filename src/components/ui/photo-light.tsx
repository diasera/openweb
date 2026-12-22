"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { useGraphics } from "@/components/3d/graphics-provider";
import { loadImageElement } from "@/lib/media/image-element";
import type { MediaSlide } from "@/lib/media/slides";
import { softenPixels } from "@/lib/media/soft-light";
import { gradientCss } from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";
import { slideThumbnailSrc } from "./slide-media";
import styles from "./photo-light.module.css";

/** Lebar bertahap: foto diperkecil, dihaluskan di ukuran terkecil, lalu dibesarkan lagi. */
const SOFTEN_STEPS = [64, 32, 64, 128] as const;
const PIXEL_STEP = Math.min(...SOFTEN_STEPS);

async function soften(src: string): Promise<string> {
  const image = await loadImageElement(src, { errorMessage: "Cahaya foto gagal dimuat." });
  const ratio = image.naturalHeight / image.naturalWidth;
  let source: HTMLImageElement | HTMLCanvasElement = image;
  for (const width of SOFTEN_STEPS) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = Math.max(2, Math.round(width * ratio));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Kanvas tidak tersedia.");
    context.imageSmoothingQuality = "high";
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    if (width === PIXEL_STEP) {
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      softenPixels(pixels.data, canvas.width, canvas.height);
      context.putImageData(pixels, 0, 0);
    }
    source = canvas;
  }
  return (source as HTMLCanvasElement).toDataURL("image/jpeg", 0.92);
}

/** Hasil disimpan selama tab terbuka, jadi pin berikutnya langsung bercahaya tanpa kedip. */
const softened = new Map<string, string>();
const softening = new Map<string, Promise<string>>();

function softenOnce(src: string): Promise<string> {
  const running = softening.get(src);
  if (running) return running;
  const job = soften(src).then((result) => {
    softened.set(src, result);
    return result;
  });
  softening.set(src, job);
  return job;
}

function useSoftLight(src: string | null, enabled: boolean): string | undefined {
  const [soft, setSoft] = useState(() => (src ? softened.get(src) : undefined));
  useEffect(() => {
    if (!src || soft || !enabled) return;
    let alive = true;
    softenOnce(src).then(
      (result) => alive && setSoft(result),
      // Berkas kecilnya tetap tampil dengan penyaring CSS.
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [enabled, soft, src]);
  return soft;
}

interface PhotoLightLayer {
  slide: MediaSlide;
  /** Sedang atau sebentar lagi terlihat, jadi boleh disiapkan. */
  near: boolean;
  /** Letak foto di layar: `--light-y` dan `--light-h` (langsung atau lewat `layerClassName`). */
  style?: CSSProperties;
}

/**
 * Cahaya latar dari foto yang sedang dilihat. Satu lapis per foto; yang
 * digambar hanya satu, atau dua selama berbaur (`mixPhotoLight`). Tidak tampil
 * di mode ringan, hemat data, kontras tinggi, dan kurangi transparansi.
 */
export function PhotoLight({
  layers,
  shown,
  className,
  layerClassName,
}: {
  layers: readonly PhotoLightLayer[];
  /** Id foto yang terlihat saat pertama dipasang; sesudahnya diatur `mixPhotoLight`. */
  shown: string | undefined;
  className?: string;
  layerClassName?: string;
}) {
  const { lite } = useGraphics();
  if (lite) return null;
  return (
    <div aria-hidden="true" className={cn(styles.light, className)}>
      {layers.map((layer) => (
        <LightLayer
          key={layer.slide.id}
          layer={layer}
          shown={layer.slide.id === shown}
          className={layerClassName}
        />
      ))}
    </div>
  );
}

function LightLayer({
  layer: { slide, near, style },
  shown,
  className,
}: {
  layer: PhotoLightLayer;
  shown: boolean;
  className?: string;
}) {
  const src = slideThumbnailSrc(slide);
  const soft = useSoftLight(src, near);
  const paint = soft ?? src;
  return (
    <div
      data-light={slide.id}
      data-shown={shown || undefined}
      data-raw={Boolean(src && !soft) || undefined}
      className={cn(styles.layer, className)}
      style={
        {
          ...style,
          "--light": paint ? `url("${paint}")` : gradientCss(slide.id),
        } as CSSProperties
      }
    />
  );
}

/**
 * Baurkan cahaya dua foto mengikuti geseran, langsung di DOM tanpa render
 * ulang. `root` boleh memuat beberapa PhotoLight sekaligus.
 */
export function mixPhotoLight(root: HTMLElement, from: string, to: string | null, mix: number) {
  for (const layer of root.querySelectorAll<HTMLElement>("[data-light]")) {
    const id = layer.dataset.light;
    const strength = id === from ? 1 : id === to ? mix : 0;
    layer.style.display = strength > 0 ? "block" : "none";
    layer.style.opacity = String(strength);
    layer.toggleAttribute("data-mixing", id === to && strength > 0);
  }
}
