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
import { requestJson } from "@/lib/api/client";
import {
  setMediaSessionAction,
  setMediaSessionMetadata,
  setMediaSessionPlaybackState,
  setMediaSessionPosition,
} from "@/lib/music/media-session";
import {
  persistMusicEnabled,
  persistMusicMuted,
  persistMusicTime,
  persistMusicTrackId,
  readMusicState,
  readMusicTime,
  readMusicTrackId,
} from "@/lib/music/persistence";
import type { AudioReactorController } from "@/lib/audio/audio-reactor";
import { clampMusicStart } from "@/lib/music/pin-music";
import {
  IDLE_SOUNDTRACK,
  PLAYLIST_RESUME_DELAY_MS,
  beginSoundtrack,
  endSoundtrack,
  playlistOwnsAudio,
  settleSoundtrack,
  type PlaylistSnapshot,
  type SoundtrackState,
} from "@/lib/music/soundtrack";
import type { PublicMusicTrack } from "@/lib/music/types";
import { loadOnDemand } from "@/lib/utils/on-demand";

type LibraryStatus = "idle" | "loading" | "ready" | "empty" | "error";
export type MusicRepeatMode = "off" | "all" | "one";

/** Lagu konten (mis. Pin) yang sedang memegang pemutar. */
export type ContentSoundtrack = {
  ownerId: string;
  track: PublicMusicTrack;
  startSeconds: number;
  /** Peramban menunggu sentuhan pertama sebelum boleh bersuara. */
  blocked: boolean;
};

/** Sentuhan yang dihitung peramban sebagai izin memutar suara. */
const ACTIVATION_EVENTS = ["pointerup", "keydown", "touchend"] as const;

interface MusicContextValue {
  siteName: string;
  /** Playlist latar situs. */
  tracks: PublicMusicTrack[];
  /** Lagu yang sedang dimuat pemutar: soundtrack konten bila ada, selain itu lagu playlist. */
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
  soundtrack: ContentSoundtrack | null;
  /** Lagu konten mengambil alih pemutar; playlist dijeda dan posisinya diingat. */
  startSoundtrack: (ownerId: string, track: PublicMusicTrack, startSeconds: number) => Promise<void>;
  /** Tampilan konten ditinggal: lagunya berhenti, playlist dipulihkan setelah jeda singkat. */
  stopSoundtrack: (ownerId: string) => void;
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

function isPlaybackBlocked(error: unknown) {
  return error instanceof DOMException && error.name === "NotAllowedError";
}

function isPlaybackAborted(error: unknown) {
  return error instanceof DOMException && error.name === "AbortError";
}

/** Muat sumber audio; reaktor frekuensi hanya untuk berkas yang aman CORS. */
async function loadAudioSource(audio: HTMLAudioElement, url: string) {
  const { isCorsSafeAudioUrl } = await loadOnDemand(
    () => import("@/lib/audio/audio-reactor"),
  );
  if (isCorsSafeAudioUrl(url, window.location.origin)) {
    audio.crossOrigin = "anonymous";
  } else {
    audio.removeAttribute("crossorigin");
  }
  audio.src = url;
  audio.load();
}

function playbackError(error: unknown) {
  if (isPlaybackBlocked(error)) {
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
  // Keputusan soundtrack dibaca handler audio secara sinkron, jadi disimpan
  // di ref; salinan state hanya untuk tampilan.
  const soundtrackRef = useRef<SoundtrackState>(IDLE_SOUNDTRACK);
  const settleTimer = useRef<number | null>(null);
  /** Playlist dilanjutkan otomatis: jangan mengembangkan pemutar. */
  const quietResume = useRef(false);
  const releaseGestureWait = useRef<(() => void) | null>(null);
  const [soundtrack, setSoundtrack] = useState<ContentSoundtrack | null>(null);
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

  const currentTrack = soundtrack?.track ?? tracks[currentIndex] ?? null;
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
        // Hanya hiasan: bila gagal diunduh, lagunya tetap jalan.
        void import("@/lib/audio/audio-reactor").then(({ AudioReactorController }) => {
          if (cancelled) return;
          audioReactorRef.current ??= new AudioReactorController();
          audioReactorRef.current.start(audio);
        }, () => {});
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
      const playlist = await requestJson<{ tracks: PublicMusicTrack[] }>(
        "/api/music",
        {},
        "Playlist belum bisa dimuat.",
      );
      const nextTracks = compatibleAudioTracks(playlist.tracks);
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

  const cancelGestureWait = useCallback(() => {
    releaseGestureWait.current?.();
    releaseGestureWait.current = null;
  }, []);

  const cancelSettle = useCallback(() => {
    if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
    settleTimer.current = null;
  }, []);

  const clearSoundtrack = useCallback(() => {
    cancelSettle();
    cancelGestureWait();
    soundtrackRef.current = IDLE_SOUNDTRACK;
    setSoundtrack(null);
  }, [cancelGestureWait, cancelSettle]);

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
      // Playlist mengambil alih: soundtrack konten (atau jedanya) selesai.
      clearSoundtrack();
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
        await loadAudioSource(audio, track.audio_url);
      } else if (startAt !== undefined) {
        // Lagu yang sama sudah termuat: langsung lompat ke titik mulai.
        audio.currentTime = startAt;
        resumeTime.current = 0;
      }
      if (playAfter) await playAudio(audio);
    },
    [clearSoundtrack, playAudio, tracks],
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
      // Mematikan musik latar tidak menghentikan lagu konten yang sedang tampil.
      if (!soundtrackRef.current.active) audioRef.current?.pause();
      setEnabledState(false);
      setExpandedPath(null);
      persistMusicEnabled(false);
    },
    [enable],
  );

  const openPlayer = useCallback(async () => {
    setExpandedPath(pathnameRef.current);
    if (soundtrackRef.current.active) return;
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

  /** Pengunjung memilih playlist dari pemutar saat lagu konten aktif. */
  const takeOverFromSoundtrack = useCallback(() => {
    if (!soundtrackRef.current.active && !soundtrackRef.current.snapshot) return;
    clearSoundtrack();
    setEnabledState(true);
    persistMusicEnabled(true);
  }, [clearSoundtrack]);

  const playTrackAt = useCallback(
    async (index: number) => {
      takeOverFromSoundtrack();
      await selectTrack(index, true);
    },
    [selectTrack, takeOverFromSoundtrack],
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
    if (soundtrackRef.current.active) {
      if (audio.paused) await playAudio(audio);
      else audio.pause();
      return;
    }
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

  /** Tunggu sentuhan pertama, lalu putar soundtrack yang tadi ditolak peramban. */
  const waitForGesture = useCallback(
    (ownerId: string) => {
      cancelGestureWait();
      function resume() {
        cancelGestureWait();
        const audio = audioRef.current;
        if (!audio || soundtrackRef.current.active?.ownerId !== ownerId) return;
        void audio
          .play()
          .then(() =>
            setSoundtrack((current) =>
              current?.ownerId === ownerId ? { ...current, blocked: false } : current,
            ),
          )
          .catch(() => undefined);
      }
      for (const type of ACTIVATION_EVENTS) document.addEventListener(type, resume, true);
      releaseGestureWait.current = () => {
        for (const type of ACTIVATION_EVENTS) document.removeEventListener(type, resume, true);
      };
    },
    [cancelGestureWait],
  );

  const startSoundtrack = useCallback(
    async (ownerId: string, track: PublicMusicTrack, startSeconds: number) => {
      const audio = audioRef.current;
      if (!audio) return;
      if (compatibleAudioTracks([track]).length === 0) {
        throw new Error("Format lagu ini belum didukung peramban ini.");
      }
      cancelSettle();
      cancelGestureWait();
      const state = soundtrackRef.current;
      let playlist: PlaylistSnapshot = { resume: false, time: 0, hadSource: false };
      if (!state.active && !state.snapshot) {
        const hadSource = Boolean(audio.getAttribute("src"));
        playlist = { resume: hadSource && !audio.paused, time: audio.currentTime, hadSource };
        if (hadSource) persistMusicTime(audio.currentTime);
      }
      soundtrackRef.current = beginSoundtrack(state, { ownerId, track, startSeconds }, playlist);
      setSoundtrack({ ownerId, track, startSeconds, blocked: false });
      setError(null);
      setCurrentTime(startSeconds);
      setDuration(track.duration_seconds ?? 0);
      if (audio.src !== track.audio_url) {
        // Titik mulai diterapkan di onLoadedMetadata setelah durasi diketahui.
        await loadAudioSource(audio, track.audio_url);
      } else {
        audio.currentTime = clampMusicStart(startSeconds, audio.duration || track.duration_seconds);
      }
      if (soundtrackRef.current.active?.ownerId !== ownerId) return;
      try {
        await audio.play();
      } catch (reason) {
        if (soundtrackRef.current.active?.ownerId !== ownerId || isPlaybackAborted(reason)) return;
        if (isPlaybackBlocked(reason)) {
          setSoundtrack((current) =>
            current?.ownerId === ownerId ? { ...current, blocked: true } : current,
          );
          waitForGesture(ownerId);
          return;
        }
        throw new Error("Lagu ini tidak dapat diputar.");
      }
    },
    [cancelGestureWait, cancelSettle, waitForGesture],
  );

  // Pemulihan playlist berjalan dari timer; ref ini memberi nilai terbaru.
  const restoreTarget = useRef({ currentIndex, tracks, selectTrack });
  useEffect(() => {
    restoreTarget.current = { currentIndex, tracks, selectTrack };
  }, [currentIndex, selectTrack, tracks]);

  const restorePlaylist = useCallback(() => {
    settleTimer.current = null;
    const { state, restore } = settleSoundtrack(soundtrackRef.current);
    soundtrackRef.current = state;
    const audio = audioRef.current;
    if (!restore || !audio) return;
    const target = restoreTarget.current;
    const track = target.tracks[target.currentIndex];
    if (restore.hadSource && track) {
      quietResume.current = restore.resume;
      void target
        .selectTrack(target.currentIndex, restore.resume, undefined, restore.time)
        .catch(() => {
          quietResume.current = false;
        });
      return;
    }
    // Sebelumnya pemutar belum memuat playlist: kembalikan ke keadaan kosong.
    audio.removeAttribute("src");
    audio.load();
    setCurrentTime(0);
    setDuration(track?.duration_seconds ?? 0);
  }, []);

  const stopSoundtrack = useCallback(
    (ownerId: string) => {
      const state = soundtrackRef.current;
      if (state.active?.ownerId !== ownerId) return;
      cancelGestureWait();
      audioRef.current?.pause();
      soundtrackRef.current = endSoundtrack(state, ownerId);
      setSoundtrack(null);
      cancelSettle();
      settleTimer.current = window.setTimeout(restorePlaylist, PLAYLIST_RESUME_DELAY_MS);
    },
    [cancelGestureWait, cancelSettle, restorePlaylist],
  );

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const nextMuted = !prev;
      if (audioRef.current) audioRef.current.muted = nextMuted;
      persistMusicMuted(nextMuted);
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
    if (soundtrackRef.current.active) {
      // Dari lagu konten, tombol berikutnya pindah ke playlist.
      takeOverFromSoundtrack();
      await selectTrack(currentIndex + 1, true);
      return;
    }
    const target = pickNextIndex(true);
    if (target === null) return;
    await selectTrack(target, isPlaying);
  }, [currentIndex, isPlaying, pickNextIndex, selectTrack, takeOverFromSoundtrack]);

  const previous = useCallback(async () => {
    if (soundtrackRef.current.active) {
      takeOverFromSoundtrack();
      await selectTrack(currentIndex, true);
      return;
    }
    const audio = audioRef.current;
    if (audio && audio.currentTime > 4) {
      audio.currentTime = 0;
      return;
    }
    await selectTrack(currentIndex - 1, isPlaying);
  }, [currentIndex, isPlaying, selectTrack, takeOverFromSoundtrack]);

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
      setMuted(persisted.muted);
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
    // Peramban ponsel yang ketat hanya mengizinkan elemen audio bersuara bila
    // pernah diputar di dalam sentuhan. Panggilan putar tanpa sumber pada
    // sentuhan pertama membuka izin itu tanpa bunyi, sehingga lagu konten bisa
    // menyala otomatis setelah pengunjung mengetuk kartu.
    function unlock() {
      for (const type of ACTIVATION_EVENTS) document.removeEventListener(type, unlock, true);
      const audio = audioRef.current;
      if (!audio || audio.getAttribute("src")) return;
      void audio.play().catch(() => undefined);
      audio.pause();
    }
    for (const type of ACTIVATION_EVENTS) document.addEventListener(type, unlock, true);
    return () => {
      for (const type of ACTIVATION_EVENTS) document.removeEventListener(type, unlock, true);
    };
  }, []);

  const soundtrackOn = soundtrack !== null;
  useEffect(() => {
    if (!soundtrackOn) return;
    // Video yang diputar bersuara menang atas lagu konten.
    function pauseForVideoSound(event: Event) {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement)) return;
      if (video.paused || video.muted || video.volume === 0) return;
      audioRef.current?.pause();
    }
    document.addEventListener("play", pauseForVideoSound, true);
    document.addEventListener("volumechange", pauseForVideoSound, true);
    return () => {
      document.removeEventListener("play", pauseForVideoSound, true);
      document.removeEventListener("volumechange", pauseForVideoSound, true);
    };
  }, [soundtrackOn]);

  useEffect(
    () => () => {
      if (settleTimer.current !== null) window.clearTimeout(settleTimer.current);
      releaseGestureWait.current?.();
    },
    [],
  );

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
      currentTrack,
      // Lagu konten bukan bagian antrean playlist.
      currentIndex: soundtrack ? -1 : currentIndex,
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
      soundtrack,
      startSoundtrack,
      stopSoundtrack,
      togglePlayback,
      next,
      previous,
      seek,
    }),
    [
      siteName,
      tracks,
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
      soundtrack,
      startSoundtrack,
      stopSoundtrack,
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
            const content = soundtrackRef.current.active;
            if (content) {
              const start = clampMusicStart(content.startSeconds, audio.duration);
              if (start > 0) audio.currentTime = start;
              return;
            }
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
            // Posisi lagu konten tidak boleh menimpa posisi playlist tersimpan.
            const playlistSecond =
              playlistOwnsAudio(soundtrackRef.current) && second !== persistedSecond.current;
            if (playlistSecond && second % 5 === 0) {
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
          onPlay={(event) => {
            // Putar tanpa sumber hanya pembuka izin pada sentuhan pertama.
            if (!event.currentTarget.getAttribute("src")) return;
            setIsPlaying(true);
            // Lagu konten cukup dikendalikan kapsulnya sendiri; pemutar tidak mengembang.
            if (soundtrackRef.current.active) return;
            if (currentTrack) failedTrackIds.current.delete(currentTrack.id);
            if (quietResume.current) {
              quietResume.current = false;
              return;
            }
            // Seperti presentation transient antarmuka modern: baru mengembang setelah audio
            // benar-benar berhasil diputar, bukan saat play masih diminta.
            setExpandedPath(pathnameRef.current);
          }}
          onPause={(event) => {
            if (!event.currentTarget.getAttribute("src")) return;
            setIsPlaying(false);
            if (playlistOwnsAudio(soundtrackRef.current)) {
              persistMusicTime(event.currentTarget.currentTime);
            }
          }}
          muted={muted}
          onEnded={() => {
            const content = soundtrackRef.current.active;
            if (content && audioRef.current) {
              // Lagu konten berulang dari titik mulainya selama kontennya tampil.
              const audio = audioRef.current;
              audio.currentTime = clampMusicStart(content.startSeconds, audio.duration);
              void audio.play().catch(() => undefined);
              return;
            }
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
          onError={() => {
            const content = soundtrackRef.current.active;
            if (content) {
              setError("Lagu ini tidak dapat diputar.");
              stopSoundtrack(content.ownerId);
              return;
            }
            recoverFromPlaybackError();
          }}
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
