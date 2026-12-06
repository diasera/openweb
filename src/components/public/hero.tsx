import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { normalizeMediaDimensions } from "@/lib/media/display";
import { cn } from "@/lib/utils/cn";
import { KineticWords, MotionLink, blurDelay, wordsDelay } from "@/components/motion";
import { LazyLiquidGlassLens } from "@/components/ui/lazy-liquid-glass-lens";
import styles from "./hero.module.css";

export interface HeroAction {
  label: string;
  href: string;
  primary?: boolean;
}

export interface HeroProps {
  /** Judul di atas foto; null = disembunyikan admin (h1 tetap ada, sr-only). */
  title: string | null;
  /** Teks h1. Sama dengan title saat tampil, nama website saat disembunyikan. */
  headline: string;
  subtitle?: string | null;
  imageUrl?: string | null;
  imageWidth?: number | null;
  imageHeight?: number | null;
  badge?: string | null;
  /** Aksi cepat di tepi bawah Hero (dipakai halaman Beranda agar pengunjung langsung terarah). */
  actions?: readonly HeroAction[];
  /** Gambar LCP halaman depan; pratinjau admin mematikannya. */
  priority?: boolean;
  /** Kedalaman berbasis scroll & lensa Liquid Glass interaktif; pratinjau admin mematikannya. */
  scrollMotion?: boolean;
  /** Pratinjau admin: h1 menjadi elemen biasa agar halaman admin tidak punya dua h1. */
  headingLevel?: "h1" | "p";
}

/**
 * Hero editorial multi-fungsi dengan lensa Liquid Glass WebGL2 interaktif
 * (bekerja baik DENGAN foto maupun TANPA foto): membiaskan gambar/panggung
 * cahaya secara nyata mengikuti pointer, lengkap dengan hierarki tipografi
 * adaptif dan tombol aksi kaca.
 */
export function Hero({
  title,
  headline,
  subtitle,
  imageUrl,
  imageWidth,
  imageHeight,
  badge,
  actions,
  priority = true,
  scrollMotion = true,
  headingLevel = "h1",
}: HeroProps) {
  const dimensions = normalizeMediaDimensions(
    imageWidth,
    imageHeight,
    UPLOAD_LIMITS.mediaMaxDimension,
  );
  // Tier lebar mengikuti kolom PageShell: <lg padding 1rem/sisi, md max-w-4xl, lg max-w-6xl.
  const sizes = "(max-width: 1023px) min(calc(100vw - 2rem), 896px), 1152px";
  const imageRatio = dimensions ? dimensions.width / dimensions.height : null;
  const compactPanorama = Boolean(imageRatio && imageRatio >= 2.5);
  const ultraWidePanorama = Boolean(imageRatio && imageRatio >= 4);
  const extremePanorama = Boolean(imageRatio && imageRatio >= 6);
  const Heading = headingLevel;
  const hasActions = Boolean(actions && actions.length > 0 && !extremePanorama);
  const hasCopy = Boolean(title || subtitle || badge || hasActions);
  const titleDelay = badge ? 140 : 0;
  const subtitleDelay = titleDelay + (title ? 260 : 0);

  return (
    <section
      data-site-hero
      aria-label={headingLevel === "h1" ? undefined : "Pratinjau hero"}
      className={cn(
        "@container relative w-full",
        styles.stage,
        scrollMotion && styles.scrollDepth,
      )}
    >
      <div
        data-depth-tilt
        className={cn(
          styles.card,
          "rounded-ios-lg bg-surface shadow-elevated relative w-full overflow-hidden @min-[56rem]:rounded-[2rem]",
        )}
      >
        <div
          data-hero-media
          className={cn(
            styles.media,
            "bg-surface-2 relative w-full",
            !imageUrl && "aspect-366/260 @min-[38rem]:aspect-2/1 @min-[56rem]:aspect-21/9",
            imageUrl && !compactPanorama && "@min-[56rem]:max-h-[34rem] overflow-hidden",
          )}
        >
          <div className={cn(styles.settle, !imageUrl && "absolute inset-0", imageUrl && !compactPanorama && "h-full")}>
            {imageUrl && dimensions ? (
              <Image
                src={imageUrl}
                alt=""
                width={dimensions.width}
                height={dimensions.height}
                preload={priority}
                fetchPriority={priority ? "high" : undefined}
                sizes={sizes}
                className={cn(
                  "block w-full",
                  compactPanorama
                    ? "h-auto"
                    : "h-auto @min-[56rem]:h-full @min-[56rem]:max-h-[34rem] @min-[56rem]:object-cover @min-[56rem]:object-center",
                )}
              />
            ) : imageUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={imageUrl}
                alt=""
                loading={priority ? "eager" : undefined}
                decoding="async"
                fetchPriority={priority ? "high" : undefined}
                className="block h-auto w-full @min-[56rem]:max-h-[34rem] @min-[56rem]:object-cover"
              />
            ) : (
              <div
                className="liquid-gradient absolute inset-0 overflow-hidden"
                aria-hidden="true"
              >
                {!scrollMotion && (
                  <>
                    <span className={styles.blob} />
                    <span className={styles.blob} />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Lensa Liquid Glass WebGL2: melayang & membiaskan foto asli maupun panggung cahaya */}
          {scrollMotion && (
            <LazyLiquidGlassLens imageUrl={imageUrl} className="z-[1]" />
          )}

          {/* Scrim bawah editorial agar teks & tombol aksi selalu terbaca >= AA */}
          {hasCopy && (
            <div
              className={cn(
                "pointer-events-none absolute inset-0 z-[2] bg-linear-to-t to-transparent",
                title
                  ? "from-black/78 via-black/24 via-48%"
                  : "from-black/72 via-black/14 via-42%",
              )}
            />
          )}
        </div>

        {/* Tepi spekular tipis: bingkai kaca kokoh di sekeliling Hero */}
        <span className={styles.rim} aria-hidden="true" />

        <div
          data-hero-copy
          className={cn(
            styles.copy,
            "text-shadow-sm absolute inset-x-4 bottom-4 z-[3] flex flex-col gap-3 text-white @min-[42rem]:flex-row @min-[42rem]:items-end @min-[42rem]:justify-between",
            !compactPanorama && "@min-[38rem]:inset-x-7 @min-[38rem]:bottom-7",
            extremePanorama && "inset-x-3 bottom-3",
          )}
        >
          <div className="min-w-0 max-w-2xl">
            {badge && (
              <p
                title={compactPanorama ? badge : undefined}
                className={cn(
                  styles.badge,
                  "motion-blur-in mb-2.5 inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-caption1 font-semibold tracking-wide text-white/95",
                  compactPanorama && "@max-[40rem]:hidden",
                  ultraWidePanorama && "text-caption2",
                )}
              >
                <span className={styles.badgeDot} aria-hidden="true" />
                <span className="truncate">{badge}</span>
              </p>
            )}
            <Heading
              title={compactPanorama && title ? title : undefined}
              style={wordsDelay(titleDelay)}
              className={cn(
                title
                  ? "font-display max-w-2xl text-title1 font-bold tracking-tight text-balance wrap-break-word @min-[38rem]:text-large-title @min-[56rem]:text-display"
                  : "sr-only",
                title && compactPanorama && "truncate text-title3 @min-[38rem]:text-title2",
                title && ultraWidePanorama && "text-headline @min-[38rem]:text-title3",
                title && extremePanorama && "text-subhead @min-[38rem]:text-headline",
              )}
            >
              {title && !compactPanorama ? <KineticWords text={headline} /> : headline}
            </Heading>
            {subtitle && (
              <p
                style={blurDelay(subtitleDelay)}
                className={cn(
                  "motion-blur-in max-w-xl text-subhead leading-snug text-white/92 wrap-anywhere @min-[56rem]:text-callout",
                  title ? "mt-2" : "mt-0 font-medium",
                  compactPanorama && "mt-1 line-clamp-1",
                  ultraWidePanorama && "text-footnote",
                  extremePanorama && "mt-0.5 text-caption1",
                  extremePanorama && "@max-[28rem]:hidden",
                )}
              >
                {subtitle}
              </p>
            )}
          </div>

          {hasActions && actions && (
            <div
              style={blurDelay(subtitleDelay + 80)}
              className="motion-blur-in flex shrink-0 flex-wrap items-center gap-2"
            >
              {actions.map((action) => (
                <MotionLink
                  key={action.href}
                  href={action.href}
                  className={cn(
                    "motion-pressable inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-xs font-semibold tracking-tight transition-all sm:text-[13px]",
                    action.primary
                      ? "bg-white text-[#0b0b0e] shadow-md hover:bg-white/92"
                      : "border border-white/28 bg-black/35 text-white backdrop-blur-md hover:bg-black/50",
                  )}
                >
                  <span>{action.label}</span>
                  <ArrowUpRight className="size-3.5 opacity-80" aria-hidden="true" />
                </MotionLink>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
