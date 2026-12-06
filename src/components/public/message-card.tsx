"use client";

import { Music2, Pause, Play } from "lucide-react";
import { Card } from "@/components/ui/card";
import { RelativeTime } from "@/components/ui/relative-time";
import { useToast } from "@/components/ui/toast";
import { useMusic } from "@/components/public/music";
import { MusicBars } from "@/components/public/music/music-bars";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { pastelTint } from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";
import { formatSiteDate } from "@/lib/utils/time";
import { MessageLike } from "./message-like";
import { StoryShareButton } from "./story-share-button";

/**
 * Kartu pesan anonim. Mendukung tint adaptif tema, pemutar langsung kapsul
 * Songfess ke Dynamic Island, tombol suka, dan ekspor Kartu Story 9:16.
 */
export function MessageCard({
  message,
  compact = false,
}: {
  message: PublicMessage;
  /** Mode ringkas untuk rail horizontal Beranda agar tinggi seragam & anti-spam. */
  compact?: boolean;
}) {
  const music = useMusic();
  const { toast } = useToast();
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

  function handlePlaySongfess() {
    if (!attachedTrack) return;
    void music.playTrackById(attachedTrack.id).catch((error: unknown) => {
      toast.error(
        error instanceof Error ? error.message : "Lagu tidak dapat diputar.",
      );
    });
  }

  return (
    <Card
      variant="elevated"
      className={cn(
        "overflow-hidden",
        compact
          ? "flex h-full min-h-[7.5rem] flex-col justify-between p-3.5"
          : "p-3.5 sm:p-4",
      )}
    >
      {/* Lapisan wash pastel lembut di atas permukaan kaca cair agar rim Fresnel tetap utuh */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-65 dark:opacity-50"
        style={{
          backgroundImage: `radial-gradient(120% 95% at 0% 0%, ${pastelTint(message.id)}, transparent 78%)`,
        }}
      />
      <p
        className={cn(
          "text-foreground relative leading-relaxed whitespace-pre-line wrap-break-word",
          compact ? "line-clamp-3 text-footnote" : "text-subhead",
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
          className="motion-pressable glass-well relative mt-2.5 flex w-full items-center gap-2.5 rounded-2xl px-2.5 py-2 text-left transition-colors hover:bg-white/40 dark:hover:bg-white/10"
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
            <MusicBars
              playing
              className="text-primary-readable shrink-0 scale-75"
            />
          )}
        </button>
      ) : parsed.trackId ? (
        <p className="glass-pill-subtle text-muted mt-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium">
          <Music2 className="size-3 shrink-0" aria-hidden="true" />
          Lagu Songfess sudah tidak tersedia di playlist
        </p>
      ) : null}

      <div
        className={cn(
          "text-muted flex items-center justify-between gap-2 text-caption1",
          compact ? "mt-2.5 pt-1" : "mt-2.5",
        )}
      >
        <span className="shrink-0 whitespace-nowrap">
          <RelativeTime iso={message.created_at} />
        </span>
        <div className="flex shrink-0 items-center gap-1">
          <StoryShareButton
            spec={{
              kind: "quote",
              siteName: music.siteName,
              text: parsed.text,
              songLabel,
              dateLabel: formatSiteDate(message.created_at),
              filename: `pesan-${message.id.slice(0, 8)}`,
            }}
          />
          <MessageLike id={message.id} likes={message.likes} />
        </div>
      </div>
    </Card>
  );
}
