"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  setMediaSessionAction,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  setMediaSessionPosition,
} from "@/lib/music/media-session";
import {
  persistMusicEnabled,
  persistMusicTime,
  persistMusicTrackId,
  readMusicState,
  readMusicTime,
  readMusicTrackId,
} from "@/lib/music/persistence";
import type { AudioReactorController } from "@/lib/audio/audio-reactor";
import { mergeGuestTracks } from "@/lib/music/pin-music";
import type { PublicMusicTrack } from "@/lib/music/types";

type LibraryStatus = "idle" | "loading" | "ready" | "empty" | "error";
export type MusicRepeatMode = "off" | "all" | "one";

interface MusicContextValue {
  siteName: string;
  /** Antrean pemutar: playlist situs + lagu Pin yang sedang/pernah diputar. */
  tracks: PublicMusicTrack[];
  /** Playlist latar situs saja (tanpa lagu tamu dari Pin). */
  playlist: PublicMusicTrack[];
  currentTrack: PublicMusicTrack | null;
  currentIndex: number;
  enabled: boolean;
  expanded: boolean;
  queueOpen: boolean;
  isPlaying: boolean;
  muted: boolean;
  shuffle: boolean;
  repeatMode: MusicRepeatMode;
  status: LibraryStatus;
  error: string | null;
  setEnabled: (value: boolean) => Promise<void>;
  openPlayer: () => Promise<void>;
  closePlayer: () => void;
  toggleQueue: () => void;
  toggleMute: () => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  playTrackAt: (index: number) => Promise<void>;
  playTrackById: (trackId: string) => Promise<void>;
  /** Putar lagu mana pun dari pustaka (mis. musik Pin) mulai detik tertentu. */
  playTrack: (track: PublicMusicTrack, startSeconds?: number) => Promise<void>;
  togglePlayback: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seek: (seconds: number) => void;
}

interface MusicPlaybackTimeValue {
  currentTime: number;
  duration: number;
}

const SiteNameContext = createContext<string>("Ruang Bersama");
const MusicContext = createContext<MusicContextValue | null>(null);
const MusicPlaybackTimeContext = createContext<MusicPlaybackTimeValue>({
  currentTime: 0,
  duration: 0,
});

function clampIndex(index: number, length: number) {
  if (length === 0) return 0;
  return ((index % length) + length) % length;
}

function compatibleAudioTracks(tracks: PublicMusicTrack[]): PublicMusicTrack[] {
  if (typeof document === "undefined") return tracks;
  const audio = document.createElement("audio");
  return tracks.filter(
    (track) =>
      !track.mime_type || audio.canPlayType(track.mime_type) !== "",
  );
}

function playbackError(error: unknown) {
  if (error instanceof DOMException && error.name === "NotAllowedError") {
    return "Browser menunggu sentuhanmu. Tekan tombol putar sekali lagi.";
  }
  return "Audio tidak dapat diputar. Coba lagu berikutnya.";
}

export function MusicProvider({
  siteName,
  initialTracks,
  children,
}: {
  siteName: string;
  initialTracks: PublicMusicTrack[];
  children: ReactNode;
}) {
  const pathname = usePathname();
  const pathnameRef = useRef(pathname);
  const audioRef = useRef<HTMLAudioElement>(null);
  const audioReactorRef = useRef<AudioReactorController | null>(null);
  const loadPromise = useRef<Promise<PublicMusicTrack[]> | null>(
    initialTracks.length > 0 ? Promise.resolve(initialTracks) : null,
  );
  const resumeTime = useRef(0);
  const persistedSecond = useRef(-1);
  const failedTrackIds = useRef(new Set<string>());
  const guestTracksRef = useRef<PublicMusicTrack[]>([]);
  const [guestIds, setGuestIds] = useState<ReadonlySet<string>>(() => new Set());
  const [tracks, setTracks] = useState<PublicMusicTrack[]>(initialTracks);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [enabled, setEnabledState] = useState(false);
  const [expandedPath, setExpandedPath] = useState<string | null>(null);
  const [queueExpandedPath, setQueueExpandedPath] = useState<string | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<MusicRepeatMode>("all");
  const [status, setStatus] = useState<LibraryStatus>(
    initialTracks.length > 0 ? "ready" : "idle",
  );
  const [error, setError] = useState<string | null>(null);

  const currentTrack = tracks[currentIndex] ?? null;
  const playlist = useMemo(
    () => (guestIds.size === 0 ? tracks : tracks.filter((track) => !guestIds.has(track.id))),
    [guestIds, tracks],
  );
  const expanded = expandedPath === pathname;
  const queueOpen = expanded && queueExpandedPath === pathname;

  useEffect(() => {
    pathnameRef.current = pathname;
    // Presentasi expanded bersifat transient dan tidak boleh hidup kembali
    // ketika pengguna kembali ke pathname lama.
    const frame = window.requestAnimationFrame(() => setExpandedPath(null));
    return () => window.cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    // Sinyal status audio + reaktor frekuensi Web Audio API ke kartu 4D & aurora GLSL.
    // AudioReactorController dimuat malas saat lagu benar-benar diputar agar tidak membebani bundle awal.
    let cancelled = false;
    document.documentElement.dataset.musicPlaying = isPlaying ? "true" : "false";
    const audio = audioRef.current;
    if (isPlaying && audio) {
      if (audioReactorRef.current) {
        audioReactorRef.current.start(audio);
      } else {
        void import("@/lib/audio/audio-reactor").then(({ AudioReactorController }) => {
          if (cancelled) return;
          audioReactorRef.current ??= new AudioReactorController();
          audioReactorRef.current.start(audio);
        });
      }
    } else {
      audioReactorRef.current?.stop();
    }
    return () => {
      cancelled = true;
      document.documentElement.dataset.musicPlaying = "false";
    };
  }, [isPlaying]);

  useEffect(() => {
    return () => {
      audioReactorRef.current?.dispose();
      audioReactorRef.current = null;
    };
  }, []);

  const loadTracks = useCallback(async (force = false) => {
    if (!force && loadPromise.current) return loadPromise.current;
    setStatus("loading");
    setError(null);
    const promise = (async () => {
      const { fetchPublicMusicTracks } = await import(
        "@/lib/music/browser-library"
      );
      // Lagu Pin yang sedang antre tetap ikut walau playlist dimuat ulang.
      const nextTracks = mergeGuestTracks(
        compatibleAudioTracks(await fetchPublicMusicTracks()),
        guestTracksRef.current,
      );
      setTracks(nextTracks);
      setStatus(nextTracks.length > 0 ? "ready" : "empty");
      if (nextTracks.length > 0) {
        const savedId = readMusicTrackId();
        const savedIndex = nextTracks.findIndex((track) => track.id === savedId);
        setCurrentIndex(savedIndex >= 0 ? savedIndex : 0);
      } else {
        setCurrentIndex(0);
      }
      return nextTracks;
    })().catch((reason: unknown) => {
      const message = reason instanceof Error ? reason.message : "Gagal membaca playlist.";
      setStatus("error");
      setError(message);
      loadPromise.current = null;
      throw new Error(message);
    });
    loadPromise.current = promise;
    try {
      return await promise;
    } finally {
      if (force) loadPromise.current = null;
    }
  }, []);

  const playAudio = useCallback(async (audio: HTMLAudioElement) => {
    try {
      await audio.play();
      setError(null);
    } catch (reason) {
      const message = playbackError(reason);
      setError(message);
      throw new Error(message);
    }
  }, []);

  const selectTrack = useCallback(
    async (
      index: number,
      playAfter: boolean,
      sourceTracks?: PublicMusicTrack[],
      startAt?: number,
    ) => {
      const available = sourceTracks ?? tracks;
      if (available.length === 0) throw new Error("Playlist masih kosong.");
      const nextIndex = clampIndex(index, available.length);
      const track = available[nextIndex];
      const audio = audioRef.current;
      if (!track || !audio) return;
      const firstSource = !audio.getAttribute("src");
      if (startAt !== undefined) {
        resumeTime.current = startAt;
      } else if (firstSource) {
        // Posisi tersimpan hanya milik lagu yang tersimpan (bisa lagu Pin).
        resumeTime.current = readMusicTrackId() === track.id ? readMusicTime() : 0;
      } else {
        resumeTime.current = 0;
      }
      setCurrentIndex(nextIndex);
      setCurrentTime(startAt ?? 0);
      setDuration(track.duration_seconds ?? 0);
      persistMusicTrackId(track.id);
      persistMusicTime(startAt ?? 0);
      if (audio.src !== track.audio_url) {
        const { isCorsSafeAudioUrl } = await import("@/lib/audio/audio-reactor");
        if (isCorsSafeAudioUrl(track.audio_url, window.location.origin)) {
          audio.crossOrigin = "anonymous";
        } else {
          audio.removeAttribute("crossorigin");
        }
        audio.src = track.audio_url;
        audio.load();
      } else if (startAt !== undefined) {
        // Lagu yang sama sudah termuat: langsung lompat ke titik mulai.
        audio.currentTime = startAt;
        resumeTime.current = 0;
      }
      if (playAfter) await playAudio(audio);
    },
    [playAudio, tracks],
  );

  const recoverFromPlaybackError = useCallback(() => {
    if (currentTrack) failedTrackIds.current.add(currentTrack.id);
    setIsPlaying(false);

    for (let offset = 1; offset <= tracks.length; offset += 1) {
      const nextIndex = clampIndex(currentIndex + offset, tracks.length);
      const candidate = tracks[nextIndex];
      if (!candidate || failedTrackIds.current.has(candidate.id)) continue;
      setError("Lagu ini tidak kompatibel. Mencoba lagu berikutnya…");
      void selectTrack(nextIndex, true).catch((reason: unknown) => {
        setError(
          reason instanceof Error
            ? reason.message
            : "Lagu berikutnya tidak dapat diputar.",
        );
      });
      return;
    }

    setEnabledState(false);
    persistMusicEnabled(false);
    setError("Tidak ada lagu yang dapat diputar oleh browser ini.");
  }, [currentIndex, currentTrack, selectTrack, tracks]);

  const enable = useCallback(async () => {
    failedTrackIds.current.clear();
    setEnabledState(true);
    persistMusicEnabled(true);
    let available: PublicMusicTrack[];
    try {
      available = await loadTracks(tracks.length === 0);
    } catch (reason) {
      setEnabledState(false);
      persistMusicEnabled(false);
      throw reason;
    }
    available = compatibleAudioTracks(available);
    if (available.length !== tracks.length) setTracks(available);
    if (available.length === 0) {
      setEnabledState(false);
      persistMusicEnabled(false);
      setExpandedPath(pathnameRef.current);
      throw new Error(
        "Playlist belum berisi lagu yang kompatibel dengan browser ini.",
      );
    }
    const savedId = readMusicTrackId();
    const savedIndex = available.findIndex((track) => track.id === savedId);
    await selectTrack(savedIndex >= 0 ? savedIndex : 0, true, available);
  }, [loadTracks, selectTrack, tracks.length]);

  const setEnabled = useCallback(
    async (value: boolean) => {
      if (value) {
        await enable();
        return;
      }
      audioRef.current?.pause();
      setEnabledState(false);
      setExpandedPath(null);
      persistMusicEnabled(false);
    },
    [enable],
  );

  const openPlayer = useCallback(async () => {
    setExpandedPath(pathnameRef.current);
    if (!enabled) {
      await enable();
      return;
    }
    const previousId = currentTrack?.id;
    const available = await loadTracks(true).catch(() => []);
    if (
      available.length > 0 &&
      previousId &&
      !available.some((track) => track.id === previousId)
    ) {
      await selectTrack(0, isPlaying, available);
    }
  }, [currentTrack?.id, enable, enabled, isPlaying, loadTracks, selectTrack]);

  const closePlayer = useCallback(() => {
    setQueueExpandedPath(null);
    setExpandedPath(null);
  }, []);

  const toggleQueue = useCallback(() => {
    const current = pathnameRef.current;
    setQueueExpandedPath((prev) => (prev === current ? null : current));
  }, []);

  const playTrackAt = useCallback(
    async (index: number) => {
      await selectTrack(index, true);
    },
    [selectTrack],
  );

  useEffect(() => {
    if (!expanded) return;

    function collapseFromOutside(event: PointerEvent) {
      const target = event.target;
      if (
        target instanceof Element &&
        target.closest("[data-dynamic-island]")
      ) {
        return;
      }
      setExpandedPath(null);
    }

    function collapseFromKeyboard(event: KeyboardEvent) {
      if (event.key === "Escape") setExpandedPath(null);
    }

    document.addEventListener("pointerdown", collapseFromOutside, true);
    document.addEventListener("keydown", collapseFromKeyboard);
    return () => {
      document.removeEventListener("pointerdown", collapseFromOutside, true);
      document.removeEventListener("keydown", collapseFromKeyboard);
    };
  }, [expanded]);

  const togglePlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (!enabled) {
      await enable();
      return;
    }
    if (audio.paused) {
      if (!audio.src && currentTrack) audio.src = currentTrack.audio_url;
      await playAudio(audio);
    } else {
      audio.pause();
    }
  }, [currentTrack, enable, enabled, playAudio]);

  const playTrackById = useCallback(
    async (trackId: string) => {
      const current = pathnameRef.current;
      if (enabled && currentTrack?.id === trackId) {
        setExpandedPath(current);
        await togglePlayback();
        return;
      }
      let available = tracks;
      if (available.length === 0) {
        available = compatibleAudioTracks(await loadTracks(true));
      }
      const targetIdx = available.findIndex((item) => item.id === trackId);
      if (targetIdx < 0) {
        throw new Error("Lagu ini sudah tidak tersedia di playlist.");
      }
      setEnabledState(true);
      persistMusicEnabled(true);
      setExpandedPath(current);
      await selectTrack(targetIdx, true, available);
    },
    [currentTrack?.id, enabled, loadTracks, selectTrack, togglePlayback, tracks],
  );

  const playTrack = useCallback(
    async (track: PublicMusicTrack, startSeconds = 0) => {
      if (compatibleAudioTracks([track]).length === 0) {
        throw new Error("Format lagu ini belum didukung peramban ini.");
      }
      let available = tracks;
      if (!available.some((item) => item.id === track.id)) {
        guestTracksRef.current = mergeGuestTracks(guestTracksRef.current, [track]);
        setGuestIds(new Set(guestTracksRef.current.map((guest) => guest.id)));
        available = [...available, track];
        setTracks(available);
        setStatus("ready");
      }
      const index = available.findIndex((item) => item.id === track.id);
      setEnabledState(true);
      persistMusicEnabled(true);
      setExpandedPath(pathnameRef.current);
      await selectTrack(index, true, available, startSeconds);
    },
    [selectTrack, tracks],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const nextMuted = !prev;
      if (audioRef.current) audioRef.current.muted = nextMuted;
      return nextMuted;
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((prev) => !prev);
  }, []);

  const cycleRepeat = useCallback(() => {
    setRepeatMode((prev) =>
      prev === "all" ? "one" : prev === "one" ? "off" : "all",
    );
  }, []);

  const pickNextIndex = useCallback(
    (manualSkip: boolean): number | null => {
      if (tracks.length === 0) return null;
      if (!manualSkip && repeatMode === "one") return currentIndex;
      if (shuffle && tracks.length > 1) {
        let candidate = currentIndex;
        while (candidate === currentIndex) {
          candidate = Math.floor(Math.random() * tracks.length);
        }
        return candidate;
      }
      if (!manualSkip && repeatMode === "off" && currentIndex >= tracks.length - 1) {
        return null;
      }
      return currentIndex + 1;
    },
    [currentIndex, repeatMode, shuffle, tracks.length],
  );

  const next = useCallback(async () => {
    const target = pickNextIndex(true);
    if (target === null) return;
    await selectTrack(target, isPlaying);
  }, [isPlaying, pickNextIndex, selectTrack]);

  const previous = useCallback(async () => {
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    await selectTrack(currentIndex - 1, isPlaying);
  }, [currentIndex, isPlaying, selectTrack]);

  const seek = useCallback((seconds: number) => {
    const audio = audioRef.current;
    if (!audio || !Number.isFinite(seconds)) return;
    audio.currentTime = Math.max(0, Math.min(seconds, audio.duration || seconds));
    setCurrentTime(audio.currentTime);
  }, []);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() => {
      const persisted = readMusicState();
      const savedEnabled = persisted.enabled;
      const savedId = persisted.trackId;
      const savedTime = persisted.time;
      const available = compatibleAudioTracks(tracks);
      const removedIncompatible = available.length !== tracks.length;
      if (removedIncompatible) {
        setTracks(available);
        loadPromise.current = null;
      }
      resumeTime.current = savedTime;
      const savedIndex = available.findIndex((track) => track.id === savedId);
      if (savedIndex >= 0) setCurrentIndex(savedIndex);
      const onlyIncompatible = tracks.length > 0 && available.length === 0;
      setEnabledState(savedEnabled && !onlyIncompatible);
      if (onlyIncompatible) {
        setStatus("empty");
        setError("Playlist belum berisi lagu yang kompatibel dengan browser ini.");
        persistMusicEnabled(false);
      } else if (available.length > 0) {
        setStatus("ready");
      }
      if (savedEnabled && tracks.length === 0) {
        void loadTracks().catch(() => {
          setEnabledState(false);
          persistMusicEnabled(false);
        });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [loadTracks, tracks]);

  useEffect(() => {
    if (!currentTrack) return;
    setMediaSessionMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist || siteName,
      album: siteName,
      artwork: [
        { src: "/api/pwa/192", sizes: "192x192", type: "image/png" },
        { src: "/api/pwa/512", sizes: "512x512", type: "image/png" },
      ],
    });
    setMediaSessionAction("play", () => {
      void togglePlayback();
    });
    setMediaSessionAction("pause", () => {
      audioRef.current?.pause();
    });
    setMediaSessionAction("previoustrack", () => {
      void previous().catch(() => undefined);
    });
    setMediaSessionAction("nexttrack", () => {
      void next().catch(() => undefined);
    });
    setMediaSessionAction("seekto", (details) => {
      if (typeof details.seekTime === "number") seek(details.seekTime);
    });
    setMediaSessionAction("seekbackward", (details) => {
      seek((audioRef.current?.currentTime ?? 0) - (details.seekOffset ?? 10));
    });
    setMediaSessionAction("seekforward", (details) => {
      seek((audioRef.current?.currentTime ?? 0) + (details.seekOffset ?? 10));
    });
    return () => {
      for (const action of [
        "play",
        "pause",
        "previoustrack",
        "nexttrack",
        "seekto",
        "seekbackward",
        "seekforward",
      ] as MediaSessionAction[]) {
        setMediaSessionAction(action, null);
      }
    };
  }, [currentTrack, next, previous, seek, siteName, togglePlayback]);

  useEffect(() => {
    setMediaSessionPlaybackState(isPlaying ? "playing" : "paused");
  }, [isPlaying]);

  const context = useMemo<MusicContextValue>(
    () => ({
      siteName,
      tracks,
      playlist,
      currentTrack,
      currentIndex,
      enabled,
      expanded,
      queueOpen,
      isPlaying,
      muted,
      shuffle,
      repeatMode,
      status,
      error,
      setEnabled,
      openPlayer,
      closePlayer,
      toggleQueue,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      playTrackAt,
      playTrackById,
      playTrack,
      togglePlayback,
      next,
      previous,
      seek,
    }),
    [
      siteName,
      tracks,
      playlist,
      currentTrack,
      currentIndex,
      enabled,
      expanded,
      queueOpen,
      isPlaying,
      muted,
      shuffle,
      repeatMode,
      status,
      error,
      setEnabled,
      openPlayer,
      closePlayer,
      toggleQueue,
      toggleMute,
      toggleShuffle,
      cycleRepeat,
      playTrackAt,
      playTrackById,
      playTrack,
      togglePlayback,
      next,
      previous,
      seek,
    ],
  );

  const playbackTime = useMemo<MusicPlaybackTimeValue>(
    () => ({ currentTime, duration }),
    [currentTime, duration],
  );

  return (
    <SiteNameContext value={siteName}>
      <MusicContext value={context}>
        <MusicPlaybackTimeContext value={playbackTime}>
          {children}
        </MusicPlaybackTimeContext>
        <audio
          ref={audioRef}
          preload="metadata"
          onLoadedMetadata={(event) => {
            const audio = event.currentTarget;
            setDuration(Number.isFinite(audio.duration) ? audio.duration : 0);
            if (resumeTime.current > 0 && resumeTime.current < audio.duration) {
              audio.currentTime = resumeTime.current;
              resumeTime.current = 0;
            }
          }}
          onDurationChange={(event) => {
            const value = event.currentTarget.duration;
            if (Number.isFinite(value)) setDuration(value);
          }}
          onTimeUpdate={(event) => {
            const value = event.currentTarget.currentTime;
            setCurrentTime(value);
            const second = Math.floor(value);
            if (second !== persistedSecond.current && second % 5 === 0) {
              persistedSecond.current = second;
              persistMusicTime(value);
            }
            if (
              Number.isFinite(event.currentTarget.duration) &&
              event.currentTarget.duration > 0
            ) {
              setMediaSessionPosition({
                duration: event.currentTarget.duration,
                playbackRate: event.currentTarget.playbackRate,
                position: Math.min(value, event.currentTarget.duration),
              });
            }
          }}
          onPlay={() => {
            // Seperti presentation transient antarmuka modern: baru mengembang setelah audio
            // benar-benar berhasil diputar, bukan saat play masih diminta.
            setIsPlaying(true);
            if (currentTrack) failedTrackIds.current.delete(currentTrack.id);
            setExpandedPath(pathnameRef.current);
          }}
          onPause={(event) => {
            setIsPlaying(false);
            persistMusicTime(event.currentTarget.currentTime);
          }}
          muted={muted}
          onEnded={() => {
            const nextIdx = pickNextIndex(false);
            if (nextIdx === null) {
              setIsPlaying(false);
              return;
            }
            if (repeatMode === "one" && audioRef.current) {
              audioRef.current.currentTime = 0;
              void playAudio(audioRef.current).catch((reason: unknown) => {
                setError(reason instanceof Error ? reason.message : "Gagal mengulang lagu.");
              });
              return;
            }
            void selectTrack(nextIdx, true).catch((reason: unknown) => {
              setError(reason instanceof Error ? reason.message : "Lagu berikutnya gagal diputar.");
            });
          }}
          onError={recoverFromPlaybackError}
        />
      </MusicContext>
    </SiteNameContext>
  );
}

/** Nama situs statis tanpa berlangganan pembaruan pemutar musik. */
export function useSiteName() {
  return useContext(SiteNameContext);
}

export function useMusic() {
  const context = useContext(MusicContext);
  if (!context) throw new Error("useMusic harus dipakai di dalam MusicProvider.");
  return context;
}

/**
 * Subscribe khusus waktu putar (~4×/detik). Hanya dipakai seek bar/timer
 * agar komponen publik lain yang memakai useMusic() tidak ikut re-render.
 */
export function useMusicPlaybackTime() {
  return useContext(MusicPlaybackTimeContext);
}
