import { useCallback, useEffect, useState } from "react";
import { findTrackByContentHash } from "@/lib/music/pin-music";
import { prepareMusicFile, type PreparedMusicFile } from "@/lib/music/prepare-upload";
import type { MusicLibraryTrack, PinMusic } from "@/lib/music/types";

/** Lagu sementara dengan URL lokal, agar pratinjau memakai pemutar yang sama. */
function draftMusic(prepared: PreparedMusicFile): PinMusic {
  const url = URL.createObjectURL(prepared.file);
  return {
    track: {
      id: url,
      title: prepared.title,
      artist: null,
      audio_url: url,
      mime_type: prepared.file.type,
      duration_seconds: prepared.durationSeconds,
      sort_order: 0,
    },
    startSeconds: 0,
    upload: { file: prepared.file, contentHash: prepared.contentHash },
  };
}

/**
 * Lagu dari perangkat untuk Buat Pin. Berkas hanya disiapkan dan dipratinjau
 * secara lokal; unggahannya menunggu pin dikirim. Berkas yang sudah ada di
 * pustaka langsung memakai lagu pustaka itu.
 */
export function usePinMusicFile({
  library,
  value,
  onChange,
}: {
  library: readonly MusicLibraryTrack[];
  value: PinMusic | null;
  onChange: (music: PinMusic) => void;
}) {
  const [preparing, setPreparing] = useState(false);
  const previewUrl = value?.upload ? value.track.audio_url : null;

  // URL pratinjau lokal dilepas saat lagunya diganti, dilepas, atau form ditutup.
  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  /** Hasilnya lagu terpilih; galat berisi pesan siap tampil. */
  const pick = useCallback(
    async (source: File): Promise<PinMusic> => {
      setPreparing(true);
      try {
        const prepared = await prepareMusicFile("pin-music", source);
        const known = findTrackByContentHash(library, prepared.contentHash);
        const music: PinMusic = known ? { track: known, startSeconds: 0 } : draftMusic(prepared);
        onChange(music);
        return music;
      } finally {
        setPreparing(false);
      }
    },
    [library, onChange],
  );

  return { preparing, pick };
}

export type PinMusicFile = ReturnType<typeof usePinMusicFile>;
