import Image from "next/image";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { normalizeMediaDimensions } from "@/lib/media/display";
import { cn } from "@/lib/utils/cn";
import { KineticWords, blurDelay, wordsDelay } from "@/components/motion";
import { LazyLiquidGlassLens } from "@/components/ui/lazy-liquid-glass-lens";
import { HeroGlassActions, HeroPhotoGlassDeck } from "./hero-glass-dock";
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
  /** Aksi cepat Hero (di mobile dengan foto duduk di dock kaca DI BAWAH foto agar 0% menutup wajah). */
  actions?: readonly HeroAction[];
  /** Gambar LCP halaman depan; pratinjau admin mematikannya. */
  priority?: boolean;
  /** Kedalaman berbasis scroll & panggung kaca interaktif; pratinjau admin mematikannya. */
  scrollMotion?: boolean;
  /** Pratinjau admin: h1 menjadi elemen biasa agar halaman admin tidak punya dua h1. */
  headingLevel?: "h1" | "p";
}

/**
 * Hero editorial multi-fungsi bebas halangan subjek:
 * - Dengan foto: di mobile (<640px) foto tampil 100% utuh tanpa teks/tombol
 *   menutupi wajah — caption & aksi duduk di Liquid Glass Dock tepat di bawah
 *   foto dalam bingkai yang sama. Di desktop (>=640px) komposisi cinema frame
 *   ramping dengan bar aksi kaca tipis di tepi bawah.
 * - Tanpa foto: panggung kaca optik interaktif WebGL2 adaptif warna tema admin.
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
                {!scrollMotion && (
                  <>
                    <span className={styles.blob} />
                    <span className={styles.blob} />
                  </>
                )}
              </div>
            )}
          </div>

          {/* Panggung kaca optik WebGL2: penuh saat tanpa foto, dan hover/sentuh-only (0% tutup wajah saat diam) saat memakai foto */}
          {scrollMotion && (
            <LazyLiquidGlassLens
              imageUrl={hasPhoto ? imageUrl : null}
              hoverOnly={hasPhoto}
              className="z-[1]"
            />
          )}

          {/* Scrim bawah: di mode dengan foto HANYA tampil pada layar >=640px (mobile bersih total 100%) */}
          {hasCopy && (
            <div
              className={cn(
                "pointer-events-none absolute inset-0 z-[2] bg-linear-to-t to-transparent",
                hasPhoto && "hidden sm:block",
                title
                  ? "from-black/74 via-black/20 via-44%"
                  : "from-black/62 via-black/8 via-32%",
              )}
            />
          )}

          {/* Overlay copy & aksi: selalu di atas backdrop saat tanpa foto, dan khusus >=640px saat pakai foto */}
          <div
            data-hero-copy
            className={cn(
              styles.copy,
              "text-shadow-sm absolute inset-x-4 bottom-4 z-[3] flex flex-col gap-3 text-white @min-[42rem]:flex-row @min-[42rem]:items-end @min-[42rem]:justify-between",
              hasPhoto && "hidden sm:flex",
              !compactPanorama && "@min-[38rem]:inset-x-7 @min-[38rem]:bottom-6",
              extremePanorama && "inset-x-3 bottom-3",
            )}
          >
            <div className="min-w-0 max-w-2xl">
              {badge && (
                <p
                  title={compactPanorama ? badge : undefined}
                  className={cn(
                    styles.badge,
                    "motion-blur-in mb-2 inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pl-2 pr-3 text-caption1 font-semibold tracking-wide text-white/95",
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
              <HeroGlassActions actions={actions} delayMs={subtitleDelay + 80} />
            )}
          </div>
        </div>

        {/* Mobile Liquid Glass Action Deck DI BAWAH foto: 0% menutup wajah di 375px & 390px */}
        {hasPhoto && hasCopy && (
          <HeroPhotoGlassDeck
            badge={badge}
            title={title}
            subtitle={subtitle}
            actions={hasActions ? actions : undefined}
          />
        )}

        {/* Tepi spekular tipis: bingkai kaca kokoh di sekeliling Hero */}
        <span className={styles.rim} aria-hidden="true" />
      </div>
    </section>
  );
}
