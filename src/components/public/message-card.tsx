"use client";

import { memo, useMemo, useState } from "react";
import {
  Check,
  Cloud,
  Copy,
  Feather,
  Heart,
  MessageCircleHeart,
  Music2,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Sparkles,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/relative-time";
import { useToast } from "@/components/ui/toast";
import { triggerHaptic } from "@/components/motion";
import { useMusic, useSiteName } from "@/components/public/music";
import type { PublicMessage } from "@/lib/data";
import type { PublicMusicTrack } from "@/lib/music/types";
import { parseSongfessContent, type ParsedSongfess } from "@/lib/messages/songfess";
import {
  pastelTint,
  pickOrganicVariant,
  prismGlowAccent,
} from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";
import { formatSiteDate } from "@/lib/utils/time";
import { MessageLike } from "./message-like";
import { StoryShareButton } from "./story-share-button";

/**
 * Kartu pesan anonim 4D berlapis kedalaman Z + sisi balik 180° fisik (Pola Sarang Laba-Laba):
 * - Sisi depan: permukaan kaca 3D (`spatial-3d spatial-3d-slab`), isi pesan, kapsul
 *   Songfess dengan equalizer frekuensi audio asli (`--audio-bass/mid/treble`),
 *   Story, tombol balik 180°, dan tombol Suka.
 * - Sisi belakang (`rotateY(180deg)`): pratinjau mini Kartu Story 9:16, stempel
 *   tanggal lengkap, salin teks satu klik, unduh Story, dan tombol kembali ke depan.
 */
const WHISPER_EMBLEMS = [
  Sparkles,
  MessageCircleHeart,
  Feather,
  Cloud,
] as const;

interface MessageCardProps {
  message: PublicMessage;
  /** Mode ringkas untuk panggung 4D agar proporsi kartu seimbang & rapi. */
  compact?: boolean;
  /** Menandai kartu yang sedang menjadi fokus depan di SpatialDeck3D. */
  deckActive?: boolean;
  /** Menandakan kartu berada dalam SpatialDeck3D (otomatis menutup sisi balik saat berpindah). */
  inDeck?: boolean;
}

/**
 * Titik masuk memoized: pesan biasa hanya membaca `useSiteName()` sehingga
 * pemutaran musik tidak pernah me-render ulang seluruh daftar pesan anonim.
 */
export const MessageCard = memo(function MessageCard(props: MessageCardProps) {
  const parsed = useMemo(
    () => parseSongfessContent(props.message.content),
    [props.message.content],
  );
  if (parsed.trackId) {
    return <SongfessMessageCard {...props} parsed={parsed} />;
  }
  return <PlainMessageCard {...props} parsed={parsed} />;
});

function PlainMessageCard({
  parsed,
  ...props
}: MessageCardProps & { parsed: ParsedSongfess }) {
  const siteName = useSiteName();
  return (
    <MessageCardView
      {...props}
      parsed={parsed}
      siteName={siteName}
      attachedTrack={null}
      isThisTrackPlaying={false}
    />
  );
}

function SongfessMessageCard({
  parsed,
  ...props
}: MessageCardProps & { parsed: ParsedSongfess }) {
  const music = useMusic();
  const { toast } = useToast();
  const attachedTrack = parsed.trackId
    ? music.tracks.find((item) => item.id === parsed.trackId) ?? null
    : null;
  const isThisTrackPlaying =
    Boolean(attachedTrack) &&
    music.enabled &&
    music.isPlaying &&
    music.currentTrack?.id === attachedTrack?.id;

  function handlePlaySongfess() {
    if (!attachedTrack) return;
    triggerHaptic("tap");
    void music.playTrackById(attachedTrack.id).catch((error: unknown) => {
      toast.error(
        error instanceof Error ? error.message : "Lagu tidak dapat diputar.",
      );
    });
  }

  return (
    <MessageCardView
      {...props}
      parsed={parsed}
      siteName={music.siteName}
      attachedTrack={attachedTrack}
      isThisTrackPlaying={isThisTrackPlaying}
      onPlaySongfess={handlePlaySongfess}
    />
  );
}

function MessageCardView({
  message,
  parsed,
  siteName,
  attachedTrack,
  isThisTrackPlaying,
  onPlaySongfess,
  compact = false,
  deckActive = false,
  inDeck = false,
}: MessageCardProps & {
  parsed: ParsedSongfess;
  siteName: string;
  attachedTrack: PublicMusicTrack | null;
  isThisTrackPlaying: boolean;
  onPlaySongfess?: () => void;
}) {
  const { toast } = useToast();
  const [flipped, setFlipped] = useState(false);
  const [backMounted, setBackMounted] = useState(false);
  const [copied, setCopied] = useState(false);

  const isFlipped = flipped && (!inDeck || deckActive);
  const shapeIndex = pickOrganicVariant(message.id, 4);
  const pebbleShapeClass = `liquid-pebble liquid-pebble-${shapeIndex}`;
  // Posisikan tetesan waktu & satelit aksi menjauhi ujung lancip batu kaca agar siluet terasa alami.
  const topPillAnchor = shapeIndex === 3 ? "right-7" : "left-7";
  const bottomDockAnchor = shapeIndex === 2 ? "left-5" : "right-5";
  const emblemCorner = shapeIndex === 3 ? "left-5 top-4" : "right-5 top-4";
  const satellitePillSurface =
    "bg-white/78 hover:bg-white/94 border-white/85 shadow-[0_6px_18px_-8px_rgb(15_23_42/0.22),inset_0_1px_0_rgb(255_255_255/0.92)] dark:bg-slate-950/84 dark:hover:bg-slate-900/92 dark:border-white/18 dark:shadow-[0_8px_20px_-8px_rgb(0_0_0/0.62),inset_0_1px_0_rgb(255_255_255/0.2)]";

  const textLen = parsed.text.trim().length;
  const isCenteredQuote = textLen <= 46 && !parsed.trackId;
  const expressiveTextClass =
    textLen <= 14
      ? compact
        ? "font-display text-[1.78rem] font-bold leading-[1.12] tracking-[-0.03em] text-center text-balance sm:text-[2.1rem]"
        : "font-display text-[1.65rem] font-bold leading-[1.14] tracking-[-0.03em] text-center text-balance sm:text-[1.9rem]"
      : textLen <= 46
        ? compact
          ? "font-display text-[1.35rem] font-semibold leading-[1.24] tracking-[-0.02em] text-center text-balance sm:text-[1.54rem]"
          : "font-display text-[1.24rem] font-semibold leading-[1.26] tracking-[-0.02em] text-center text-balance sm:text-[1.4rem]"
        : textLen <= 115
          ? "text-[0.98rem] font-medium leading-relaxed sm:text-[1.0625rem]"
          : "text-subhead leading-relaxed";

  const EmblemIcon = parsed.trackId
    ? Music2
    : WHISPER_EMBLEMS[pickOrganicVariant(`${message.id}:emblem`, WHISPER_EMBLEMS.length)]!;

  const songLabel = attachedTrack
    ? `${attachedTrack.title}${attachedTrack.artist ? ` — ${attachedTrack.artist}` : ""}`
    : null;

  const fullDate = formatSiteDate(message.created_at);
  const storySpec = {
    kind: "quote" as const,
    siteName,
    text: parsed.text,
    songLabel,
    dateLabel: fullDate,
    filename: `pesan-${message.id.slice(0, 8)}`,
  };

  function handleToggleFlip() {
    triggerHaptic("tap");
    setBackMounted(true);
    setFlipped((prev) => !prev);
  }

  async function handleCopyMessage() {
    triggerHaptic("confirm");
    try {
      await navigator.clipboard.writeText(parsed.text);
      setCopied(true);
      toast.success("Isi pesan disalin");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Gagal menyalin pesan ke papan klip.");
    }
  }

  const cardSurfaceClass = cn(
    "spatial-3d spatial-3d-slab",
    pebbleShapeClass,
    isThisTrackPlaying && "spatial-audio-alive ring-1 ring-primary/40",
    deckActive &&
      "bg-white/32 ring-1 ring-white/88 dark:bg-slate-950/44 dark:ring-white/25",
    compact
      ? "flex min-h-[9.5rem] flex-col justify-center px-6 pt-6 pb-7 sm:min-h-[10.5rem] sm:px-7 sm:pt-7 sm:pb-8"
      : "flex h-full min-h-[7.25rem] flex-col justify-center px-5 pt-5.5 pb-7 sm:min-h-[7.75rem] sm:px-6 sm:pt-6 sm:pb-7.5",
  );

  return (
    <div
      data-message-flip-card
      data-flipped={isFlipped ? "true" : "false"}
      className="spatial-flip-scene relative h-full pt-3.5 pb-4.5"
    >
      <div
        className="spatial-flip-inner relative h-full"
        style={{
          transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
        }}
      >
        {/* ---- SISI DEPAN: BATU KACA ORGANIK + SATELIT ORBIT 4D ---- */}
        <div
          className={cn(
            "spatial-flip-face relative h-full",
            isFlipped ? "pointer-events-none invisible z-0" : "visible z-10",
          )}
          inert={isFlipped}
        >
          <Card variant="elevated" data-depth-tilt className={cardSurfaceClass}>
            <span
              aria-hidden="true"
              className="spatial-layer-back pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            >
              <span
                className="absolute inset-0 opacity-95 dark:opacity-78"
                style={{
                  backgroundImage: [
                    `radial-gradient(108% 92% at 10% 4%, ${pastelTint(message.id)}, transparent 68%)`,
                    `radial-gradient(86% 84% at 92% 94%, ${prismGlowAccent(message.id, 0.28)}, transparent 68%)`,
                    `linear-gradient(132deg, rgb(255 255 255 / 0.34) 0%, transparent 40%, rgb(255 255 255 / 0.14) 100%)`,
                  ].join(", "),
                }}
              />
              {/* Lingkar kaustik kaca lembut (radial-gradient GPU-ringan tanpa filter blur) */}
              <span
                className="absolute -right-7 -bottom-8 size-32 rounded-full opacity-75 dark:opacity-55"
                style={{
                  backgroundImage: `radial-gradient(circle, ${prismGlowAccent(message.id, 0.36)} 0%, transparent 72%)`,
                }}
              />
              <span className="spatial-circadian-rim absolute inset-0 rounded-[inherit]" />
            </span>

            {/* Tetesan waktu melayang menembus tepi atas pada kedalaman Z depan */}
            <span
              className={cn(
                "spatial-layer-front glass-pill-subtle text-muted absolute -top-3 z-20 inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-medium whitespace-nowrap",
                topPillAnchor,
                satellitePillSurface,
              )}
            >
              <RelativeTime iso={message.created_at} />
            </span>

            {/* Emblem kristal mini organik di sudut berlawanan (pengisi keseimbangan ruang tanpa ramai) */}
            <span
              aria-hidden="true"
              className={cn(
                "spatial-layer-mid pointer-events-none absolute grid size-7.5 place-items-center rounded-full border border-white/65 shadow-[inset_0_1px_0_rgb(255_255_255/0.85)] dark:border-white/15 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.18)]",
                emblemCorner,
              )}
              style={{ backgroundColor: prismGlowAccent(message.id, 0.2) }}
            >
              <EmblemIcon className="text-foreground/60 size-3.5 dark:text-white/70" />
            </span>

            <p
              className={cn(
                "spatial-layer-mid text-foreground relative whitespace-pre-line wrap-break-word",
                isCenteredQuote ? "mx-auto max-w-[20ch] px-3" : "pr-8",
                expressiveTextClass,
                compact && "line-clamp-4",
              )}
            >
              {parsed.text}
            </p>

            {attachedTrack ? (
              <button
                type="button"
                onClick={onPlaySongfess}
                aria-label={
                  isThisTrackPlaying
                    ? `Jeda lagu ${attachedTrack.title}`
                    : `Putar lagu ${attachedTrack.title}`
                }
                className="spatial-layer-front motion-pressable glass-well relative mt-3.5 flex w-full items-center gap-2.5 rounded-full px-2.5 py-2 text-left transition-colors hover:bg-white/40 dark:hover:bg-white/10"
              >
                <span className="gloss bg-primary text-primary-foreground grid size-7 shrink-0 place-items-center rounded-full">
                  {isThisTrackPlaying ? (
                    <Pause className="size-3.5 fill-current" aria-hidden="true" />
                  ) : (
                    <Play className="ml-0.5 size-3.5 fill-current" aria-hidden="true" />
                  )}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="text-foreground block truncate text-xs font-semibold">
                    {attachedTrack.title}
                  </span>
                  <span className="text-muted block truncate text-[11px]">
                    {attachedTrack.artist || "Songfess"}
                  </span>
                </span>
                {isThisTrackPlaying && (
                  <span
                    aria-hidden="true"
                    data-audio-spectrum
                    className="flex h-4 shrink-0 items-end gap-[2.5px] px-1"
                  >
                    <span className="spatial-eq-bar spatial-eq-bass" />
                    <span className="spatial-eq-bar spatial-eq-mid" />
                    <span className="spatial-eq-bar spatial-eq-treble" />
                    <span className="spatial-eq-bar spatial-eq-energy" />
                  </span>
                )}
              </button>
            ) : parsed.trackId ? (
              <p className="spatial-layer-mid glass-pill-subtle text-muted relative mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium">
                <Music2 className="size-3 shrink-0" aria-hidden="true" />
                Lagu Songfess sudah tidak tersedia di playlist
              </p>
            ) : null}

            {/* Gugus kapsul kontrol melayang terpisah di tepi bawah batu kaca (Z-depth +32px) */}
            <div
              className={cn(
                "spatial-layer-front absolute -bottom-4 z-20 flex items-center gap-1.5",
                bottomDockAnchor,
              )}
            >
              <button
                type="button"
                onClick={handleToggleFlip}
                aria-label="Balik kartu untuk detail & Story"
                title="Detail & Story"
                data-flip-trigger
                className={cn(
                  "motion-pressable glass-pill-subtle text-muted hover:text-foreground inline-grid size-8.5 place-items-center rounded-full transition-colors",
                  satellitePillSurface,
                )}
              >
                <RotateCw className="size-3.5" aria-hidden="true" />
              </button>
              <StoryShareButton
                spec={storySpec}
                variant="pillSm"
                className={cn("min-h-8.5", satellitePillSurface)}
              />
              <MessageLike
                id={message.id}
                likes={message.likes}
                className={satellitePillSurface}
              />
            </div>
          </Card>
        </div>

        {/* ---- SISI BELAKANG: KARTU PESAN (ROTATE Y 180°, dipasang malas saat dibalik) ---- */}
        {(backMounted || isFlipped) && (
          <div
            className={cn(
              "spatial-flip-face spatial-flip-back absolute inset-0",
              !isFlipped ? "pointer-events-none invisible z-0" : "visible z-10",
            )}
            inert={!isFlipped}
          >
          <Card
            variant="elevated"
            className={cn(
              "spatial-3d-slab flex h-full flex-col justify-center bg-white/50 px-5.5 pt-6 pb-7.5 ring-1 ring-white/85 dark:bg-slate-950/68 dark:ring-white/25 sm:px-6.5",
              pebbleShapeClass,
            )}
          >
            <span
              aria-hidden="true"
              className="spatial-layer-back pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
            >
              <span
                className="absolute inset-0 opacity-95 dark:opacity-76"
                style={{
                  backgroundImage: [
                    `radial-gradient(115% 100% at 94% 6%, ${pastelTint(message.id)}, transparent 70%)`,
                    `radial-gradient(88% 82% at 10% 94%, ${prismGlowAccent(message.id, 0.28)}, transparent 68%)`,
                  ].join(", "),
                }}
              />
              <span className="spatial-circadian-rim absolute inset-0 rounded-[inherit]" />
            </span>

            {/* Tetesan label sisi belakang melayang di tepi atas */}
            <span
              className={cn(
                "spatial-layer-front glass-pill-subtle font-display text-primary-readable absolute -top-3 z-20 inline-flex items-center rounded-full px-3 py-0.5 text-[11px] font-semibold tracking-tight whitespace-nowrap",
                topPillAnchor,
                satellitePillSurface,
              )}
            >
              Kartu Pesan
            </span>

            <div className="relative flex items-center justify-between gap-3.5">
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="text-muted flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-caption2 font-medium tabular-nums">
                  <span>{fullDate}</span>
                  <span className="inline-flex items-center gap-1">
                    <Heart className="text-primary-readable size-3" aria-hidden="true" />
                    {message.likes} suka
                  </span>
                </div>
                {songLabel ? (
                  <p className="text-foreground flex items-center gap-1.5 truncate text-footnote font-semibold">
                    <Music2 className="text-primary-readable size-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{songLabel}</span>
                  </p>
                ) : (
                  <p className="font-display text-foreground line-clamp-2 text-[1.02rem] font-medium italic leading-snug sm:text-[1.1rem]">
                    &ldquo;{parsed.text}&rdquo;
                  </p>
                )}
              </div>

              {/* Mini pratinjau proporsi Kartu Story 9:16 miring halus seperti kartu koleksi */}
              <div
                aria-hidden="true"
                className="flex h-[4.55rem] w-[2.95rem] shrink-0 rotate-2 flex-col justify-between overflow-hidden rounded-2xl border border-white/75 p-1.5 text-[6.5px] leading-tight shadow-sm dark:border-white/20"
                style={{
                  backgroundImage: `linear-gradient(155deg, ${pastelTint(message.id)}, ${prismGlowAccent(message.id, 0.3)} 92%)`,
                }}
              >
                <span className="bg-primary/75 block h-0.5 w-3.5 rounded-full" />
                <span className="text-foreground line-clamp-3 font-semibold">
                  {parsed.text}
                </span>
                <span className="text-muted truncate text-[5.5px] font-medium">Story 9:16</span>
              </div>
            </div>

            {/* Gugus aksi belakang melayang terpisah di tepi bawah */}
            <div
              className={cn(
                "spatial-layer-front absolute -bottom-4 z-20 flex items-center gap-1.5",
                bottomDockAnchor,
              )}
            >
              <button
                type="button"
                onClick={handleCopyMessage}
                aria-label="Salin isi pesan"
                className={cn(
                  "motion-pressable glass-pill-subtle text-foreground hover:text-primary-readable inline-flex min-h-8.5 items-center gap-1 rounded-full px-2.5 text-caption2 font-semibold transition-colors",
                  satellitePillSurface,
                )}
              >
                {copied ? (
                  <Check className="size-3.25 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Copy className="size-3.25" aria-hidden="true" />
                )}
                <span>{copied ? "Tersalin" : "Salin"}</span>
              </button>
              <StoryShareButton
                spec={storySpec}
                variant="pillSm"
                className={cn("min-h-8.5", satellitePillSurface)}
              />
              <button
                type="button"
                onClick={handleToggleFlip}
                aria-label="Kembali ke sisi depan kartu"
                data-flip-back-trigger
                className={cn(
                  "motion-pressable glass-pill-subtle text-primary-readable inline-flex min-h-8.5 items-center gap-1 rounded-full px-2.5 text-caption2 font-semibold",
                  satellitePillSurface,
                )}
              >
                <RotateCcw className="size-3.25" aria-hidden="true" />
                <span>Depan</span>
              </button>
            </div>
          </Card>
          </div>
        )}
      </div>
    </div>
  );
}
