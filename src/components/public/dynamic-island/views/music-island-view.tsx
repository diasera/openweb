"use client";

import type { CSSProperties } from "react";
import {
  ChevronDown,
  ListMusic,
  LoaderCircle,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { useToast } from "@/components/ui/toast";
import { MusicBars } from "@/components/public/music/music-bars";
import { useMusic, useMusicPlaybackTime } from "@/components/public/music";
import { formatClock } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";
import styles from "../dynamic-island.module.css";

function MusicTimeline({
  disabled,
  onSeek,
}: {
  disabled: boolean;
  onSeek: (seconds: number) => void;
}) {
  const { currentTime, duration } = useMusicPlaybackTime();
  const progress =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div className={styles.musicTimeline}>
      <span className={styles.musicTime}>{formatClock(currentTime)}</span>
      <input
        type="range"
        min={0}
        max={Math.max(duration, 1)}
        step={0.1}
        value={Math.min(currentTime, Math.max(duration, 1))}
        onChange={(event) => onSeek(Number(event.currentTarget.value))}
        disabled={disabled}
        aria-label="Posisi lagu"
        className={styles.musicProgress}
        style={{ "--music-progress": `${progress}%` } as CSSProperties}
      />
      <span className={styles.musicTime}>{formatClock(duration)}</span>
    </div>
  );
}

export function MusicIslandView() {
  const music = useMusic();
  const { toast } = useToast();

  function run(action: () => Promise<void>) {
    void action().catch((error: unknown) => {
      toast.error(error instanceof Error ? error.message : "Kontrol musik gagal.");
    });
  }

  const title =
    music.currentTrack?.title ||
    (music.status === "loading" ? "Membuka playlist…" : "Playlist");
  const subtitle =
    music.currentTrack?.artist ||
    music.error ||
    (music.status === "empty" ? "Belum ada lagu aktif" : "Pemutar musik");

  return (
    <div className={styles.musicPlayer} data-playing={music.isPlaying}>
      <div className={styles.musicHeader}>
        <span className={styles.musicArtwork}>
          {music.status === "loading" ? (
            <LoaderCircle className={styles.musicLoader} />
          ) : (
            <MusicBars playing={music.isPlaying} />
          )}
        </span>

        <div
          key={music.currentTrack?.id ?? music.status}
          className={styles.musicMetadata}
        >
          <p className={styles.musicTitle}>{title}</p>
          <p className={styles.musicArtist}>{subtitle}</p>
        </div>

        <MusicBars
          playing={music.isPlaying}
          className={styles.musicSignal}
        />
        <button
          type="button"
          aria-label={music.muted ? "Nyalakan suara" : "Bisukan suara"}
          aria-pressed={music.muted}
          onClick={music.toggleMute}
          className={cn(
            styles.musicClose,
            music.muted && "bg-primary/15 text-primary-readable",
          )}
        >
          {music.muted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </button>
        {music.tracks.length > 1 && (
          <button
            type="button"
            aria-label={music.queueOpen ? "Sembunyikan daftar lagu" : "Tampilkan daftar lagu"}
            aria-expanded={music.queueOpen}
            onClick={music.toggleQueue}
            className={cn(
              styles.musicClose,
              music.queueOpen && "bg-primary/15 text-primary-readable",
            )}
          >
            <ListMusic className="h-4 w-4" />
          </button>
        )}
        <button
          type="button"
          aria-label="Tutup pemutar musik"
          onClick={music.closePlayer}
          className={styles.musicClose}
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      <MusicTimeline disabled={!music.currentTrack} onSeek={music.seek} />

      <div className={styles.musicTransport}>
        <button
          type="button"
          aria-label={music.shuffle ? "Matikan acak lagu" : "Acak urutan lagu"}
          aria-pressed={music.shuffle}
          onClick={music.toggleShuffle}
          disabled={music.tracks.length <= 1}
          className={cn(
            styles.musicControl,
            music.shuffle && "text-primary-readable",
          )}
        >
          <Shuffle className="size-4" aria-hidden="true" />
        </button>
        <button
          type="button"
          aria-label="Lagu sebelumnya"
          onClick={() => run(music.previous)}
          disabled={music.tracks.length === 0}
          className={styles.musicControl}
        >
          <SkipBack className="size-5.25 fill-current" />
        </button>
        <button
          type="button"
          aria-label={music.isPlaying ? "Jeda" : "Putar"}
          onClick={() => run(music.togglePlayback)}
          disabled={music.tracks.length === 0}
          className={`${styles.musicControl} ${styles.musicPlayControl}`}
        >
          <span key={music.isPlaying ? "pause" : "play"} className={styles.musicControlIcon}>
            {music.isPlaying ? (
              <Pause className="size-6.25 fill-current" />
            ) : (
              <Play className="ml-0.5 size-6.25 fill-current" />
            )}
          </span>
        </button>
        <button
          type="button"
          aria-label="Lagu berikutnya"
          onClick={() => run(music.next)}
          disabled={music.tracks.length === 0}
          className={styles.musicControl}
        >
          <SkipForward className="size-5.25 fill-current" />
        </button>
        <button
          type="button"
          aria-label={
            music.repeatMode === "one"
              ? "Ulangi satu lagu aktif (ketuk untuk matikan)"
              : music.repeatMode === "all"
                ? "Ulangi daftar putar aktif (ketuk untuk ulangi satu lagu)"
                : "Ulangi mati (ketuk untuk ulangi daftar putar)"
          }
          aria-pressed={music.repeatMode !== "off"}
          onClick={music.cycleRepeat}
          disabled={music.tracks.length === 0}
          className={cn(
            styles.musicControl,
            music.repeatMode !== "off" && "text-primary-readable",
          )}
        >
          {music.repeatMode === "one" ? (
            <Repeat1 className="size-4" aria-hidden="true" />
          ) : (
            <Repeat className="size-4" aria-hidden="true" />
          )}
        </button>
      </div>

      {music.queueOpen && music.tracks.length > 1 && (
        <div
          role="listbox"
          aria-label="Daftar lagu"
          className={styles.musicQueue}
        >
          {music.tracks.map((track, idx) => {
            const activeTrack = idx === music.currentIndex;
            return (
              <button
                key={track.id}
                type="button"
                role="option"
                aria-selected={activeTrack}
                onClick={() => run(() => music.playTrackAt(idx))}
                className={cn(
                  styles.musicQueueItem,
                  activeTrack && styles.musicQueueItemActive,
                )}
              >
                <span className="text-muted w-4 shrink-0 text-left text-caption2 tabular-nums">
                  {activeTrack ? (
                    <MusicBars playing={music.isPlaying} className="text-primary-readable scale-75" />
                  ) : (
                    idx + 1
                  )}
                </span>
                <span className="min-w-0 flex-1 truncate text-left">
                  <span className="block truncate text-xs font-semibold">
                    {track.title}
                  </span>
                  {track.artist && (
                    <span className="text-muted block truncate text-[11px]">
                      {track.artist}
                    </span>
                  )}
                </span>
                {track.duration_seconds ? (
                  <span className="text-muted shrink-0 text-caption2 tabular-nums">
                    {formatClock(track.duration_seconds)}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
