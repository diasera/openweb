"use client";

import { useEffect, useEffectEvent, useId } from "react";
import { readMusicState } from "@/lib/music/persistence";
import { shouldAutoplay } from "@/lib/music/soundtrack";
import type { PublicMusicTrack } from "@/lib/music/types";
import { prefersSaveData } from "@/lib/utils/network";
import { useMusic } from "./music-provider";

export type ContentSoundtrackStatus = "idle" | "playing" | "paused" | "blocked";

/**
 * Pasang lagu pada tampilan konten. Dengan `autoplay`, lagu menyala saat
 * tampilan muncul; apa pun pilihannya, lagu berhenti saat tampilan ditinggal
 * dan playlist latar dipulihkan oleh pemutar global.
 */
export function useContentSoundtrack({
  track,
  startSeconds,
  autoplay = false,
}: {
  track: PublicMusicTrack;
  startSeconds: number;
  autoplay?: boolean;
}) {
  const music = useMusic();
  const ownerId = useId();
  const { startSoundtrack, stopSoundtrack } = music;
  const mine = music.soundtrack?.ownerId === ownerId ? music.soundtrack : null;
  const status: ContentSoundtrackStatus = !mine
    ? "idle"
    : mine.blocked
      ? "blocked"
      : music.isPlaying
        ? "playing"
        : "paused";

  const startOnAppear = useEffectEvent(() => {
    const muted = readMusicState().muted;
    if (!shouldAutoplay({ autoplay, muted, saveData: prefersSaveData() })) return;
    void startSoundtrack(ownerId, track, startSeconds).catch(() => undefined);
  });

  useEffect(() => {
    startOnAppear();
    return () => stopSoundtrack(ownerId);
  }, [ownerId, stopSoundtrack, track.id]);

  async function playFrom(seconds: number) {
    if (music.muted) music.toggleMute();
    await startSoundtrack(ownerId, track, seconds);
  }

  /** Ketukan kapsul: nyalakan suara, jeda, atau putar lagi. */
  async function toggle() {
    if (music.muted) {
      music.toggleMute();
      if (status === "playing") return;
    }
    if (status === "playing" || status === "paused") {
      await music.togglePlayback();
      return;
    }
    await startSoundtrack(ownerId, track, startSeconds);
  }

  return { status, muted: music.muted, toggle, playFrom };
}
