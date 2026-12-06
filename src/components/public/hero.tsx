import Image from "next/image";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { normalizeMediaDimensions } from "@/lib/media/display";
import { cn } from "@/lib/utils/cn";
import { KineticWords, blurDelay, wordsDelay } from "@/components/motion";
import { LazyLiquidGlassLens } from "@/components/ui/lazy-liquid-glass-lens";
import { HeroGlassActions } from "./hero-glass-dock";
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
  /** Aksi cepat Hero (pil putih jernih & kaca bening ramping di tepi bawah foto). */
  actions?: readonly HeroAction[];
  /** Gambar LCP halaman depan; pratinjau admin mematikannya. */
  priority?: boolean;
  /** Kedalaman berbasis scroll & panggung kaca interaktif; pratinjau admin mematikannya. */
  scrollMotion?: boolean;
  /** Pratinjau admin: h1 menjadi elemen biasa agar halaman admin tidak punya dua h1. */
  headingLevel?: "h1" | "p";
}

/**
 * Hero editorial bersih & ringan (120fps di ponsel maupun desktop):
 * - Dengan foto: merender `<Image>` murni tanpa overlay WebGL2 maupun kotak
 *   kaca abu-abu tambahan di bawah foto; scrim gradasi tipis di tepi bawah
 *   memegang teks putih & pil kaca ramping tanpa menutupi wajah.
 * - Tanpa foto: panggung cahaya adaptif warna tema + lensa WebGL2 khusus desktop.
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
  const sizes = "(max-width: 1023px) min(calc(100vw - 2rem), 896px), 1152px";
  const imageRatio = dimensions ? dimensions.width / dimensions.height : null;
  const compactPanorama = Boolean(imageRatio && imageRatio >= 2.5);
  const ultraWidePanorama = Boolean(imageRatio && imageRatio >= 4);
  const extremePanorama = Boolean(imageRatio && imageRatio >= 6);
  const Heading = headingLevel;
  const hasPhoto = Boolean(imageUrl);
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
          "glass-card rounded-ios-lg relative w-full overflow-hidden @min-[56rem]:rounded-[2rem]",
        )}
      >
        <div
          data-hero-media
          className={cn(
            styles.media,
            "bg-surface-2 relative w-full",
            !hasPhoto && "aspect-366/275 @min-[38rem]:aspect-2/1 @min-[56rem]:aspect-21/9",
            hasPhoto && !compactPanorama && "@min-[56rem]:max-h-[34rem] overflow-hidden",
          )}
        >
          <div
            className={cn(
              styles.settle,
              !hasPhoto && "absolute inset-0",
              hasPhoto && !compactPanorama && "h-full",
            )}
          >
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
                <span className={styles.blob} />
                <span className={styles.blob} />
                <span className={styles.blob} />
                <div className={cn(styles.orbs, "pointer-events-none absolute inset-0")}>
                  <span className={styles.orb} />
                  <span className={styles.orb} />
                  <span className={styles.orb} />
                </div>
              </div>
            )}
          </div>

          {/* Lensa WebGL2 HANYA untuk Hero tanpa foto di desktop; Hero berfoto tetap 100% native 120fps */}
          {!hasPhoto && scrollMotion && (
            <LazyLiquidGlassLens imageUrl={null} className="z-[1]" />
          )}

          {/* Scrim gradasi tipis di tepi bawah agar teks & pil kaca terbaca >= AA tanpa menutupi wajah */}
          {hasCopy && (
            <div
              className={cn(
                "pointer-events-none absolute inset-0 z-[2] bg-linear-to-t to-transparent",
                title
                  ? "from-black/72 via-black/20 via-42%"
                  : "from-black/62 via-black/10 via-32%",
              )}
            />
          )}

          {/* Overlay copy & pil kaca ramping menyatu elegan di tepi bawah Hero */}
          <div
            data-hero-copy
            className={cn(
              styles.copy,
              "text-shadow-sm absolute inset-x-3.5 bottom-3 z-[3] flex flex-col gap-2.5 text-white @min-[42rem]:flex-row @min-[42rem]:items-end @min-[42rem]:justify-between",
              !compactPanorama && "@min-[38rem]:inset-x-7 @min-[38rem]:bottom-6 @min-[38rem]:gap-3",
              extremePanorama && "inset-x-3 bottom-2.5",
            )}
          >
            <div className="min-w-0 max-w-2xl">
              {badge && (
                <p
                  title={compactPanorama ? badge : undefined}
                  className={cn(
                    styles.badge,
                    "motion-blur-in mb-1.5 inline-flex max-w-full items-center gap-1.5 rounded-full py-0.5 pl-2 pr-2.5 text-caption2 font-semibold tracking-wide text-white/95 @min-[38rem]:mb-2 @min-[38rem]:py-1 @min-[38rem]:pr-3 @min-[38rem]:text-caption1",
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
                    ? "font-display max-w-2xl text-title2 font-bold tracking-tight text-balance wrap-break-word @min-[38rem]:text-large-title @min-[56rem]:text-display"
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
                    "motion-blur-in max-w-xl text-footnote leading-snug text-white/92 wrap-anywhere @min-[38rem]:text-subhead @min-[56rem]:text-callout",
                    title ? "mt-1.5 @min-[38rem]:mt-2" : "mt-0 font-medium",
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
              <HeroGlassActions actions={actions} delayMs={subtitleDelay + 80} />
            )}
          </div>
        </div>

        {/* Tepi spekular tipis: bingkai kaca kokoh di sekeliling Hero */}
        <span className={styles.rim} aria-hidden="true" />
      </div>
    </section>
  );
}
