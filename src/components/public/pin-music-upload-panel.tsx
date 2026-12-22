"use client";

import type { ReactNode } from "react";
import { AudioFileField } from "@/components/ui/audio-file-field";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { PIN_AUDIO_UPLOAD_HELP, formatMegabytes } from "@/lib/constants";
import type { PinMusicFile } from "@/lib/hooks/use-pin-music-file";
import { MUSIC_TEXT_MAX } from "@/lib/music/pin-music";
import type { PinMusic } from "@/lib/music/types";
import { formatClock } from "@/lib/utils/time";

/** Tab Unggah pada pemilih musik: pilih berkas, dengarkan, lalu beri judul dan artis. */
export function PinMusicUploadPanel({
  id,
  musicFile,
  value,
  onChange,
  onLibraryMatch,
  preview,
  disabled = false,
}: {
  id: string;
  musicFile: PinMusicFile;
  /** Lagu baru yang sedang dipasang, atau null bila belum memilih berkas. */
  value: PinMusic | null;
  onChange: (music: PinMusic) => void;
  /** Berkasnya ternyata sudah ada di pustaka dan lagu itu yang dipakai. */
  onLibraryMatch: () => void;
  /** Tombol dengar milik pemilih musik. */
  preview: ReactNode;
  disabled?: boolean;
}) {
  const { toast } = useToast();
  const file = value?.upload?.file;
  const duration = value?.track.duration_seconds;

  async function pick(source: File) {
    try {
      const picked = await musicFile.pick(source);
      if (picked.upload) return;
      toast.success("Lagu ini sudah ada di pustaka", {
        description: `“${picked.track.title}” langsung dipakai tanpa mengunggah ulang.`,
      });
      onLibraryMatch();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Lagu tidak dapat dibaca.");
    }
  }

  function rename(patch: Partial<Pick<PinMusic["track"], "title" | "artist">>) {
    if (value) onChange({ ...value, track: { ...value.track, ...patch } });
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <AudioFileField
            title={
              musicFile.preparing
                ? "Menyiapkan lagu…"
                : (file?.name ?? "Pilih lagu dari perangkat")
            }
            hint={
              file
                ? [duration ? formatClock(duration) : null, formatMegabytes(file.size), "ketuk untuk ganti"]
                    .filter(Boolean)
                    .join(" · ")
                : "MP3, M4A, Ogg, WebM, FLAC, atau WAV"
            }
            disabled={disabled || musicFile.preparing}
            onChange={(event) => {
              const source = event.currentTarget.files?.[0];
              // Dikosongkan agar berkas yang sama bisa dipilih lagi.
              event.currentTarget.value = "";
              if (source) void pick(source);
            }}
          />
        </div>
        {preview}
      </div>
      {value && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Judul lagu" htmlFor={`${id}-title`}>
            <Input
              id={`${id}-title`}
              value={value.track.title}
              maxLength={MUSIC_TEXT_MAX}
              disabled={disabled}
              onChange={(event) => rename({ title: event.currentTarget.value })}
            />
          </Field>
          <Field label="Artis (opsional)" htmlFor={`${id}-artist`}>
            <Input
              id={`${id}-artist`}
              value={value.track.artist ?? ""}
              maxLength={MUSIC_TEXT_MAX}
              disabled={disabled}
              onChange={(event) => rename({ artist: event.currentTarget.value || null })}
            />
          </Field>
        </div>
      )}
      <p className="text-muted text-caption1">{PIN_AUDIO_UPLOAD_HELP}</p>
    </div>
  );
}
