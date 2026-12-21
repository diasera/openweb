"use client";

import { Music2, Pause, Play } from "lucide-react";
import { useToast } from "@/components/ui/toast";
import type { PublicMusicTrack } from "@/lib/music/types";
import { cn } from "@/lib/utils/cn";
import { MusicBars } from "./music-bars";
import { useMusic } from "./music-provider";

/**
 * Kapsul kaca "♪ Judul — Artis" untuk musik Pin. Diputar lewat pemutar
 * global, jadi playlist latar berhenti sendiri dan kontrolnya muncul di
 * Kapsul Atas. Tanpa putar otomatis: pengunjung mengetuk sekali.
 */
export function PinMusicButton({
  track,
  startSeconds,
  compact = false,
  className,
}: {
  track: PublicMusicTrack;
  startSeconds: number;
  /** Versi kecil untuk kartu moderasi dan pemilih musik. */
  compact?: boolean;
  className?: string;
}) {
  const music = useMusic();
  const { toast } = useToast();
  const active = music.enabled && music.currentTrack?.id === track.id;
  const playing = active && music.isPlaying;
  const label = track.artist ? `${track.title} — ${track.artist}` : track.title;

  async function onClick() {
    try {
      if (active) await music.togglePlayback();
      else await music.playTrack(track, startSeconds);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Lagu tidak dapat diputar.");
    }
  }

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      aria-pressed={playing}
      aria-label={`${playing ? "Jeda" : "Putar"} musik: ${label}`}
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
          playing ? "bg-primary text-primary-foreground" : "bg-foreground/8 dark:bg-white/12",
        )}
      >
        {playing ? (
          <Pause className={compact ? "size-2.5" : "size-3"} aria-hidden="true" />
        ) : (
          <Play className={cn(compact ? "size-2.5" : "size-3", "translate-x-px")} aria-hidden="true" />
        )}
      </span>
      {playing ? (
        <MusicBars playing className="shrink-0" />
      ) : (
        <Music2 className="text-muted size-3.5 shrink-0" aria-hidden="true" />
      )}
      <span className="min-w-0 truncate">{label}</span>
    </button>
  );
}
