"use client";

import { Music2, Pause, Play, VolumeX } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import type { PublicMusicTrack } from "@/lib/music/types";
import { cn } from "@/lib/utils/cn";
import { MusicBars } from "./music-bars";
import { useContentSoundtrack } from "./use-content-soundtrack";

/**
 * Kapsul kaca "♪ Judul — Artis" untuk musik konten. Dengan `autoplay`, lagu
 * menyala saat konten tampil dan berhenti saat ditinggal (halaman Pin).
 * Tanpa `autoplay`, kapsul menjadi tombol dengar (moderasi, pemilih musik).
 */
export function PinMusicButton({
  track,
  startSeconds,
  autoplay = false,
  compact = false,
  titleOnly = false,
  className,
}: {
  track: PublicMusicTrack;
  startSeconds: number;
  autoplay?: boolean;
  /** Versi kecil untuk kartu moderasi dan pemilih musik. */
  compact?: boolean;
  /** Hanya judul yang tampil; artisnya tetap dibacakan pembaca layar. */
  titleOnly?: boolean;
  className?: string;
}) {
  const soundtrack = useContentSoundtrack({ track, startSeconds, autoplay });
  const { toast } = useToast();
  const label = track.artist ? `${track.title} — ${track.artist}` : track.title;
  const active = soundtrack.status !== "idle";
  const silent = soundtrack.status === "blocked" || (active && soundtrack.muted);
  const playing = soundtrack.status === "playing" && !soundtrack.muted;
  const iconSize = compact ? "size-2.5" : "size-3";

  async function onClick() {
    try {
      await soundtrack.toggle();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Lagu tidak dapat diputar.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      aria-pressed={playing}
      aria-label={`${silent ? "Nyalakan suara" : playing ? "Jeda" : "Putar"} musik: ${label}`}
      className={cn(
        "motion-pressable glass-button text-foreground inline-flex max-w-full items-center rounded-full font-semibold",
        compact ? "h-8 gap-1.5 px-2.5 text-caption2" : "h-9 gap-2 pr-3.5 pl-1.5 text-xs",
        className,
      )}
    >
      <span
        className={cn(
          "gloss grid shrink-0 place-items-center rounded-full",
          compact ? "size-5" : "size-6.5",
          playing || silent ? "bg-primary text-primary-foreground" : "bg-foreground/8 dark:bg-white/12",
          silent && "motion-safe:animate-pulse",
        )}
      >
        {silent ? (
          <VolumeX className={iconSize} aria-hidden="true" />
        ) : playing ? (
          <Pause className={iconSize} aria-hidden="true" />
        ) : (
          <Play className={cn(iconSize, "translate-x-px")} aria-hidden="true" />
        )}
      </span>
      {playing ? (
        <MusicBars playing className="shrink-0" />
      ) : (
        <Music2 className="text-muted size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 truncate">
        {soundtrack.status === "blocked" && (
          <span className="text-primary-readable">Ketuk untuk suara · </span>
        )}
        {titleOnly ? track.title : label}
      </span>
    </button>
  );
}
