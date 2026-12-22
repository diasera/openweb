"use client";

import { useState } from "react";
import { Check, Music2, Pause, Play, X } from "lucide-react";
import { PinMusicButton } from "@/components/public/music/pin-music-button";
import { useContentSoundtrack } from "@/components/public/music/use-content-soundtrack";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { useToast } from "@/components/ui/toast";
import type { PinMusicFile } from "@/lib/hooks/use-pin-music-file";
import { clampMusicStart, filterMusicByQuery } from "@/lib/music/pin-music";
import type { PinMusic, PublicMusicTrack } from "@/lib/music/types";
import { cn } from "@/lib/utils/cn";
import { formatClock } from "@/lib/utils/time";
import { PinMusicUploadPanel } from "./pin-music-upload-panel";

type MusicSource = "library" | "upload";

const SOURCES: { value: MusicSource; label: string }[] = [
  { value: "library", label: "Pustaka" },
  { value: "upload", label: "Unggah" },
];

/**
 * Musik Pin: kapsul lagu terpilih, lalu sheet kaca berisi pustaka (cari dan
 * dengarkan), tab Unggah untuk lagu dari perangkat, dan penggeser titik
 * mulai. Dipakai Buat Pin dan Edit postingan (yang hanya memakai pustaka).
 */
export function PinMusicPicker({
  id,
  library,
  musicFile,
  value,
  onChange,
  disabled = false,
}: {
  /** ID tombol pembuka; label field menunjuk ke sini. */
  id: string;
  library: readonly PublicMusicTrack[];
  /** Diisi = pengguna boleh mengunggah lagu sendiri. */
  musicFile?: PinMusicFile;
  value: PinMusic | null;
  onChange: (music: PinMusic | null) => void;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [pickedSource, setPickedSource] = useState<MusicSource>("library");
  const source: MusicSource = !musicFile
    ? "library"
    : library.length === 0
      ? "upload"
      : pickedSource;
  const preparing = musicFile?.preparing ?? false;
  const visible = filterMusicByQuery(library, query);
  const selected = value?.track ?? null;
  const maxStart = selected?.duration_seconds
    ? clampMusicStart(selected.duration_seconds, selected.duration_seconds)
    : 0;

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {value && (
        <>
          <PinMusicButton track={value.track} startSeconds={value.startSeconds} compact />
          {value.startSeconds > 0 && (
            <span className="text-muted text-caption2 tabular-nums">
              mulai {formatClock(value.startSeconds)}
            </span>
          )}
          <button
            type="button"
            onClick={() => onChange(null)}
            disabled={disabled}
            aria-label="Lepas musik"
            className="motion-pressable text-muted hover:text-foreground grid size-8 place-items-center rounded-full disabled:opacity-50"
          >
            <X className="size-3.5" aria-hidden="true" />
          </button>
        </>
      )}
      <Button
        id={id}
        type="button"
        variant="glass"
        size="sm"
        disabled={disabled}
        onClick={() => {
          setQuery("");
          setPickedSource(value?.upload ? "upload" : "library");
          setOpen(true);
        }}
        className="h-8 gap-1.5 px-3 text-xs"
      >
        <Music2 className="size-3.5" aria-hidden="true" />
        {preparing ? "Menyiapkan lagu…" : value ? "Ubah" : "Tambah musik"}
      </Button>

      <Modal open={open} onClose={() => setOpen(false)} title="Pilih musik">
        <div className="space-y-3">
          {musicFile && library.length > 0 && (
            <Segmented
              label="Sumber lagu"
              options={SOURCES}
              value={source}
              onChange={setPickedSource}
            />
          )}
          {source === "upload" && musicFile && (
            <PinMusicUploadPanel
              id={id}
              musicFile={musicFile}
              value={value?.upload ? value : null}
              onChange={onChange}
              onLibraryMatch={() => setPickedSource("library")}
              disabled={disabled}
              preview={value?.upload ? <TrackPreviewButton track={value.track} /> : null}
            />
          )}
          {source === "library" && (
            <SearchInput
              value={query}
              onChange={setQuery}
              label="Cari lagu"
              placeholder="Cari judul atau artis…"
              maxLength={60}
            />
          )}
          {source === "library" && visible.length === 0 && (
            <p className="text-muted py-6 text-center text-subhead">Tidak ada lagu yang cocok.</p>
          )}
          {source === "library" && visible.length > 0 && (
            <ul className="max-h-[42dvh] space-y-1 overflow-y-auto overscroll-contain">
              {visible.map((track) => {
                const isSelected = selected?.id === track.id;
                return (
                  <li key={track.id} className="flex items-center gap-1">
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      disabled={disabled || preparing}
                      onClick={() => onChange(isSelected ? null : { track, startSeconds: 0 })}
                      className={cn(
                        "motion-pressable flex min-w-0 flex-1 items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors",
                        isSelected
                          ? "bg-primary/12 ring-primary/40 ring-1"
                          : "hover:bg-foreground/[0.04] dark:hover:bg-white/[0.05]",
                      )}
                    >
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-xl",
                          isSelected ? "bg-primary text-primary-foreground" : "bg-foreground/6 text-muted dark:bg-white/10",
                        )}
                      >
                        {isSelected ? (
                          <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                        ) : (
                          <Music2 className="size-4" aria-hidden="true" />
                        )}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-subhead font-semibold">{track.title}</span>
                        <span className="text-muted block truncate text-caption1">
                          {[track.artist, track.duration_seconds ? formatClock(track.duration_seconds) : null]
                            .filter(Boolean)
                            .join(" · ") || "Tanpa nama artis"}
                        </span>
                      </span>
                    </button>
                    <TrackPreviewButton track={track} />
                  </li>
                );
              })}
            </ul>
          )}

          {value && maxStart > 0 && Boolean(value.upload) === (source === "upload") && (
            <div className="glass-pill-subtle space-y-2 rounded-2xl p-3">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor={`${id}-start`} className="text-caption1 font-semibold">
                  Mulai dari <span className="tabular-nums">{formatClock(value.startSeconds)}</span>
                </label>
                <StartPreviewButton track={value.track} startSeconds={value.startSeconds} />
              </div>
              <input
                id={`${id}-start`}
                type="range"
                min={0}
                max={maxStart}
                step={1}
                value={value.startSeconds}
                disabled={disabled}
                onChange={(event) =>
                  onChange({
                    ...value,
                    startSeconds: clampMusicStart(
                      Number(event.currentTarget.value),
                      value.track.duration_seconds,
                    ),
                  })
                }
                className="accent-primary w-full"
              />
            </div>
          )}

          <Button type="button" className="w-full" onClick={() => setOpen(false)}>
            Selesai
          </Button>
        </div>
      </Modal>
    </div>
  );
}

/** Hook lagu yang sama dengan halaman Pin; pratinjau berhenti saat sheet ditutup. */
function usePreview(track: PublicMusicTrack, startSeconds: number) {
  const soundtrack = useContentSoundtrack({ track, startSeconds });
  const { toast } = useToast();
  async function run(action: () => Promise<void>) {
    try {
      await action();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Lagu tidak dapat diputar.");
    }
  }
  return { soundtrack, run };
}

function TrackPreviewButton({ track }: { track: PublicMusicTrack }) {
  const { soundtrack, run } = usePreview(track, 0);
  const playing = soundtrack.status === "playing";
  return (
    <button
      type="button"
      onClick={() => void run(soundtrack.toggle)}
      aria-label={`${playing ? "Jeda" : "Dengarkan"} ${track.title}`}
      aria-pressed={playing}
      className="motion-pressable glass-pill-subtle text-muted hover:text-foreground grid size-9 shrink-0 place-items-center rounded-full"
    >
      {playing ? (
        <Pause className="size-3.5" aria-hidden="true" />
      ) : (
        <Play className="size-3.5 translate-x-px" aria-hidden="true" />
      )}
    </button>
  );
}

function StartPreviewButton({
  track,
  startSeconds,
}: {
  track: PublicMusicTrack;
  startSeconds: number;
}) {
  const { soundtrack, run } = usePreview(track, startSeconds);
  const playing = soundtrack.status === "playing";
  return (
    <button
      type="button"
      onClick={() =>
        void run(() => (playing ? soundtrack.toggle() : soundtrack.playFrom(startSeconds)))
      }
      className="motion-pressable text-primary-readable text-caption1 font-semibold"
    >
      {playing ? "Jeda" : "Dengar dari sini"}
    </button>
  );
}
