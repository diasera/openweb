"use client";

import { useCallback, useState } from "react";
import Image, { getImageProps, type ImageProps } from "next/image";
import { ChevronLeft, ChevronRight, Film } from "lucide-react";
import type { MediaSlide } from "@/lib/media/slides";
import { gradientCss } from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";

/**
 * Satu item carousel dalam ukuran penuh: foto, video dengan kontrol, atau
 * gradien bila belum ada URL. Mengisi penuh wadahnya, jadi pemanggil wajib
 * `relative`. Dipakai MediaCarousel dan panggung halaman Pin.
 */
export function SlideMedia({
  slide,
  alt,
  sizes,
  fit = "contain",
  preload = false,
  near = false,
  instant = false,
  unoptimized = false,
  videoMuted = false,
}: {
  slide: MediaSlide;
  alt: string;
  sizes: string;
  fit?: "contain" | "cover";
  /** Foto LCP: dimuat paling dulu. */
  preload?: boolean;
  /** Bersebelahan dengan item aktif, jadi boleh dimuat sebelum terlihat. */
  near?: boolean;
  /** Foto yang sudah tampil di halaman sebelumnya: gambar di bingkai pertama tanpa kedip. */
  instant?: boolean;
  /** Signed URL/blob tidak boleh disimpan cache optimizer Next. */
  unoptimized?: boolean;
  videoMuted?: boolean;
}) {
  if (!slide.url) {
    return <span className="absolute inset-0" style={{ background: gradientCss(slide.id) }} />;
  }
  if (slide.type === "video") {
    return (
      <video
        controls
        playsInline
        muted={videoMuted}
        preload={near ? "metadata" : "none"}
        aria-label={alt}
        className="absolute inset-0 h-full w-full bg-black object-contain"
      >
        <source src={slide.url} type={slide.mime_type ?? undefined} />
        Browser ini belum dapat memutar codec video tersebut.
      </video>
    );
  }
  return (
    <ResilientImage
      src={slide.url}
      alt={alt}
      fill
      sizes={sizes}
      preload={preload}
      fetchPriority={preload ? "high" : undefined}
      loading={preload ? undefined : near ? "eager" : "lazy"}
      decoding={instant ? "sync" : "async"}
      unoptimized={unoptimized}
      draggable={false}
      className={cn("select-none", fit === "cover" ? "object-cover" : "object-contain")}
    />
  );
}

/**
 * Mengabarkan gambar yang gagal dimuat (koneksi server lambat, kuota
 * pengoptimal habis). Pendengarnya dipasang langsung di <img>: `onError` milik
 * next/image memuat ulang foto saat hidrasi, sedangkan elemen pembungkus
 * memutus foto `fill` dari wadahnya yang berposisi.
 */
function useImageFailure() {
  const [failed, setFailed] = useState(false);
  const ref = useCallback((image: HTMLImageElement | null) => {
    if (!image) return;
    const report = () => setFailed(true);
    // Gagal sebelum hidrasi: peristiwanya sudah lewat, tetapi hasilnya terbaca.
    if (image.complete && image.currentSrc && image.naturalWidth === 0) report();
    image.addEventListener("error", report);
    return () => image.removeEventListener("error", report);
  }, []);
  return { failed, ref };
}

/**
 * Foto utama lewat pengoptimal gambar. Bila pengoptimalnya gagal, berkas
 * aslinya diambil langsung, jadi fotonya tidak berubah menjadi ikon rusak.
 */
export function ResilientImage({ alt, unoptimized, ...image }: ImageProps) {
  const { failed, ref } = useImageFailure();
  return <Image {...image} ref={ref} alt={alt} unoptimized={unoptimized || failed} />;
}

/** Sisi berkas kecil dalam piksel CSS; layar rapat memakai berkas dua kalinya. */
const THUMBNAIL_SIZE = 64;

/**
 * Alamat berkas kecil sebuah foto (128px), sama dengan yang dipilih
 * SlideThumbnail di layar rapat, jadi cahaya latar tidak menambah unduhan.
 */
export function slideThumbnailSrc(slide: Pick<MediaSlide, "type" | "url">): string | null {
  if (slide.type === "video" || !slide.url) return null;
  return getImageProps({
    src: slide.url,
    alt: "",
    width: THUMBNAIL_SIZE,
    height: THUMBNAIL_SIZE,
  }).props.src;
}

/** Isi gambar kecil sebuah item: foto, lambang video, atau gradien. Wadahnya wajib `relative`. */
export function SlideThumbnail({
  slide,
  unoptimized = false,
}: {
  slide: MediaSlide;
  unoptimized?: boolean;
}) {
  const { failed, ref } = useImageFailure();
  // Foto kecil yang gagal cukup menjadi gradien; mengambil berkas aslinya terlalu besar.
  if (!slide.url || failed) {
    return <span className="absolute inset-0" style={{ background: gradientCss(slide.id) }} />;
  }
  if (slide.type === "video") {
    return (
      <span className="absolute inset-0 grid place-items-center bg-black/45 text-white">
        <Film className="size-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <Image
      ref={ref}
      src={slide.url}
      alt=""
      width={THUMBNAIL_SIZE}
      height={THUMBNAIL_SIZE}
      unoptimized={unoptimized}
      draggable={false}
      className="absolute inset-0 size-full object-cover"
    />
  );
}

/** Tombol panah carousel untuk tetikus; induknya memakai `group/slides`. */
export function SlideArrow({
  direction,
  label,
  onClick,
  className,
}: {
  direction: "previous" | "next";
  label: string;
  onClick: () => void;
  className?: string;
}) {
  const Icon = direction === "previous" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={cn(
        "glass-button absolute top-1/2 z-10 hidden size-9 -translate-y-1/2 place-items-center rounded-full opacity-0 [transition:opacity_var(--motion-fast)_ease-out,transform_var(--motion-sheet)_var(--motion-spring-bouncy)] group-focus-within/slides:opacity-100 group-hover/slides:opacity-100 pointer-fine:grid",
        direction === "previous" ? "left-2.5" : "right-2.5",
        className,
      )}
    >
      <Icon className="relative size-5" aria-hidden="true" />
    </button>
  );
}

/** Video di item yang tidak terlihat dijeda agar suara tidak tumpang tindih. */
export function pauseHiddenVideos(track: HTMLElement | null, active: number) {
  for (const video of track?.querySelectorAll<HTMLVideoElement>("[data-slide-index] video") ?? []) {
    const owner = video.closest<HTMLElement>("[data-slide-index]");
    if (Number(owner?.dataset.slideIndex) !== active && !video.paused) video.pause();
  }
}
