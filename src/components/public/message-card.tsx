"use client";

import { useState } from "react";
import { Check, Copy, Music2, Pause, Play, RotateCcw, RotateCw } from "lucide-react";
import { Card } from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/relative-time";
import { useToast } from "@/components/ui/toast";
import { triggerHaptic } from "@/components/motion";
import { useMusic } from "@/components/public/music";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { pastelTint } from "@/lib/utils/color";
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
export function MessageCard({
  message,
  compact = false,
  deckActive = false,
  inDeck = false,
}: {
  message: PublicMessage;
  /** Mode ringkas untuk panggung 4D agar proporsi kartu seimbang & rapi. */
  compact?: boolean;
  /** Menandai kartu yang sedang menjadi fokus depan di SpatialDeck3D. */
  deckActive?: boolean;
  /** Menandakan kartu berada dalam SpatialDeck3D (otomatis menutup sisi balik saat berpindah). */
  inDeck?: boolean;
}) {
  const music = useMusic();
  const { toast } = useToast();
  const [flipped, setFlipped] = useState(false);
  const [copied, setCopied] = useState(false);

  const isFlipped = flipped && (!inDeck || deckActive);
  const parsed = parseSongfessContent(message.content);
  const attachedTrack = parsed.trackId
    ? music.tracks.find((item) => item.id === parsed.trackId) ?? null
    : null;
  const isThisTrackPlaying =
    Boolean(attachedTrack) &&
    music.enabled &&
    music.isPlaying &&
    music.currentTrack?.id === attachedTrack?.id;

  const songLabel = attachedTrack
    ? `${attachedTrack.title}${attachedTrack.artist ? ` — ${attachedTrack.artist}` : ""}`
    : null;

  const fullDate = formatSiteDate(message.created_at);
  const storySpec = {
    kind: "quote" as const,
    siteName: music.siteName,
    text: parsed.text,
    songLabel,
    dateLabel: fullDate,
    filename: `pesan-${message.id.slice(0, 8)}`,
  };

  function handlePlaySongfess() {
    if (!attachedTrack) return;
    triggerHaptic("tap");
    void music.playTrackById(attachedTrack.id).catch((error: unknown) => {
      toast.error(
        error instanceof Error ? error.message : "Lagu tidak dapat diputar.",
      );
    });
  }

  function handleToggleFlip() {
    triggerHaptic("tap");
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
    isThisTrackPlaying && "spatial-audio-alive ring-1 ring-primary/40",
    deckActive &&
      "bg-white/28 ring-1 ring-white/85 dark:bg-slate-950/38 dark:ring-white/25",
    compact
      ? "flex min-h-[10.75rem] flex-col justify-between p-4 sm:min-h-[11.5rem] sm:p-4.5"
      : "flex min-h-[10.25rem] flex-col justify-between p-3.5 sm:p-4",
  );

  return (
    <div
      data-message-flip-card
      data-flipped={isFlipped ? "true" : "false"}
      className="spatial-flip-scene relative"
    >
      <div
        className="spatial-flip-inner relative"
        style={{
          transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
        }}
      >
        {/* ---- SISI DEPAN KARTU 4D ---- */}
        <div
          className={cn(
            "spatial-flip-face relative",
            isFlipped ? "pointer-events-none invisible z-0" : "visible z-10",
          )}
          inert={isFlipped}
        >
          <Card variant="elevated" data-depth-tilt className={cardSurfaceClass}>
            <span
              aria-hidden="true"
              className="spatial-layer-back pointer-events-none absolute inset-0 overflow-hidden rounded-card"
            >
              <span
                className="absolute inset-0 opacity-75 dark:opacity-55"
                style={{
                  backgroundImage: `radial-gradient(120% 95% at 0% 0%, ${pastelTint(message.id)}, transparent 78%)`,
                }}
              />
              <span className="spatial-circadian-rim absolute inset-0 rounded-card" />
            </span>

            <p
              className={cn(
                "spatial-layer-mid text-foreground relative leading-relaxed whitespace-pre-line wrap-break-word",
                compact ? "line-clamp-4 text-subhead font-medium" : "text-subhead",
              )}
            >
              {parsed.text}
            </p>

            {attachedTrack ? (
              <button
                type="button"
                onClick={handlePlaySongfess}
                aria-label={
                  isThisTrackPlaying
                    ? `Jeda lagu ${attachedTrack.title}`
                    : `Putar lagu ${attachedTrack.title}`
                }
                className="spatial-layer-front motion-pressable glass-well relative mt-3 flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left transition-colors hover:bg-white/40 dark:hover:bg-white/10"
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
                    className="flex h-4 shrink-0 items-end gap-[2.5px] px-0.5"
                  >
                    <span className="spatial-eq-bar spatial-eq-bass" />
                    <span className="spatial-eq-bar spatial-eq-mid" />
                    <span className="spatial-eq-bar spatial-eq-treble" />
                    <span className="spatial-eq-bar spatial-eq-energy" />
                  </span>
                )}
              </button>
            ) : parsed.trackId ? (
              <p className="spatial-layer-mid glass-pill-subtle text-muted relative mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium">
                <Music2 className="size-3 shrink-0" aria-hidden="true" />
                Lagu Songfess sudah tidak tersedia di playlist
              </p>
            ) : null}

            <div
              className={cn(
                "spatial-layer-mid text-muted relative flex items-center justify-between gap-2 text-caption1",
                compact
                  ? "mt-3 border-t border-white/45 pt-2.5 dark:border-white/10"
                  : "mt-2.5",
              )}
            >
              <span className="shrink-0 whitespace-nowrap">
                <RelativeTime iso={message.created_at} />
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={handleToggleFlip}
                  aria-label="Balik kartu 3D untuk detail & Story"
                  title="Balik kartu 3D"
                  data-flip-trigger
                  className="motion-pressable text-muted hover:bg-foreground/6 hover:text-foreground inline-grid min-h-8 min-w-8 place-items-center rounded-full transition-colors"
                >
                  <RotateCw className="size-3.5" aria-hidden="true" />
                </button>
                <StoryShareButton spec={storySpec} />
                <MessageLike id={message.id} likes={message.likes} />
              </div>
            </div>
          </Card>
        </div>

        {/* ---- SISI BELAKANG KARTU 4D (ROTATE Y 180°) ---- */}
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
              "spatial-3d-slab flex h-full flex-col justify-between bg-white/46 p-4 ring-1 ring-white/85 dark:bg-slate-950/64 dark:ring-white/25",
              !compact && "p-3.5 sm:p-4",
            )}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden rounded-card"
            >
              <span
                className="absolute inset-0 opacity-85 dark:opacity-65"
                style={{
                  backgroundImage: `radial-gradient(120% 100% at 100% 0%, ${pastelTint(message.id)}, transparent 76%)`,
                }}
              />
              <span className="spatial-circadian-rim absolute inset-0 rounded-card" />
            </span>

            <div className="relative flex items-start justify-between gap-2.5">
              <div className="min-w-0 flex-1">
                <p className="text-primary-readable text-[11px] font-bold tracking-wide uppercase">
                  Sisi Belakang · Kartu 4D
                </p>
                <p className="text-muted mt-0.5 text-caption2 tabular-nums">
                  {fullDate}
                </p>
                {songLabel && (
                  <p className="text-foreground mt-1.5 flex items-center gap-1 truncate text-caption2 font-semibold">
                    <Music2 className="text-primary-readable size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{songLabel}</span>
                  </p>
                )}
              </div>

              {/* Mini pratinjau proporsi Kartu Story 9:16 */}
              <div
                aria-hidden="true"
                className="glass-well flex h-14 w-9 shrink-0 flex-col justify-between overflow-hidden rounded-lg p-1.5 text-[6px] leading-tight shadow-xs"
                style={{
                  backgroundImage: `linear-gradient(155deg, ${pastelTint(message.id)}, transparent 88%)`,
                }}
              >
                <span className="bg-primary/70 block h-0.5 w-3 rounded-full" />
                <span className="text-foreground line-clamp-3 font-semibold">
                  {parsed.text}
                </span>
                <span className="text-muted truncate text-[5px]">9:16</span>
              </div>
            </div>

            <div className="relative mt-3 flex flex-wrap items-center justify-between gap-1.5 border-t border-white/45 pt-2.5 dark:border-white/10">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopyMessage}
                  aria-label="Salin isi pesan"
                  className="motion-pressable glass-pill-subtle text-foreground hover:text-primary-readable inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-caption2 font-semibold transition-colors"
                >
                  {copied ? (
                    <Check className="size-3.25 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.25" aria-hidden="true" />
                  )}
                  <span>{copied ? "Tersalin" : "Salin"}</span>
                </button>
                <StoryShareButton spec={storySpec} />
              </div>

              <button
                type="button"
                onClick={handleToggleFlip}
                aria-label="Kembali ke sisi depan kartu"
                data-flip-back-trigger
                className="motion-pressable glass-pill-subtle text-primary-readable inline-flex min-h-8 items-center gap-1 rounded-full px-2.5 text-caption2 font-semibold"
              >
                <RotateCcw className="size-3.25" aria-hidden="true" />
                <span>Depan</span>
              </button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
