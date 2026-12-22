"use client";

import { prepareAudioFile, probePlayableMedia } from "@/lib/media-formats";
import { musicSizeError } from "@/lib/uploads/policy";
import { sha256Hex } from "@/lib/utils/file-hash";
import { musicTitleFromFileName } from "./pin-music";

export interface PreparedMusicFile {
  file: File;
  /** Judul awal dari nama berkas. */
  title: string;
  durationSeconds: number | null;
  contentHash: string | null;
}

/**
 * Siapkan satu berkas lagu di peramban: ukuran, format, bisa diputar, durasi,
 * dan sidik berkas. Dipakai menu Musik admin dan lagu kiriman di Buat Pin.
 */
export async function prepareMusicFile(
  kind: "music" | "pin-music",
  source: File,
): Promise<PreparedMusicFile> {
  const sizeError = musicSizeError(kind, source.size);
  if (sizeError) throw new Error(sizeError);
  const { file } = await prepareAudioFile(source);
  const [metadata, contentHash] = await Promise.all([
    probePlayableMedia(file, "audio"),
    sha256Hex(file),
  ]);
  return {
    file,
    title: musicTitleFromFileName(source.name),
    durationSeconds: metadata.duration === null ? null : Math.round(metadata.duration),
    contentHash,
  };
}
