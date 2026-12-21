"use client";

import { useRef, useState } from "react";
import { Music2, X } from "lucide-react";
import { LiquidPopover } from "@/components/ui/liquid-popover";
import { useMusic } from "@/components/public/music";
import { MAX_SONGFESS_TEXT_LENGTH } from "@/lib/messages/songfess";
import { cn } from "@/lib/utils/cn";
import { InlineTextComposer } from "./inline-text-composer";
import { usePublicTextMutation } from "./use-public-text-mutation";

/** Input kirim pesan anonim (beserta pemilih lagu Songfess bila playlist tersedia). */
export function MessageComposer({
  successNote = "Terkirim! Pesanmu sudah masuk.",
}: {
  /** Catatan di bawah input setelah terkirim, mis. menjelaskan pesan perlu dipin admin. */
  successNote?: string;
}) {
  const music = useMusic();
  const [selectedTrackId, setSelectedTrackId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const pickerBtnRef = useRef<HTMLButtonElement>(null);

  const selectedTrack =
    selectedTrackId !== null
      ? music.playlist.find((track) => track.id === selectedTrackId) ?? null
      : null;

  const mutation = usePublicTextMutation({
    endpoint: "/api/pesan",
    payload: (content) => ({
      content,
      ...(selectedTrack ? { trackId: selectedTrack.id } : {}),
    }),
    successTitle: selectedTrack ? "Songfess terkirim" : "Pesan terkirim",
    successDescription: selectedTrack
      ? `Pesanmu dengan lagu "${selectedTrack.title}" sudah masuk.`
      : "Pesanmu sudah masuk.",
    successNote,
    fallbackError: "Gagal mengirim pesan",
    onSuccess: () => {
      setSelectedTrackId(null);
      setPickerOpen(false);
    },
  });

  return (
    <div className="space-y-2">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-2.5">
        <div className="min-w-0 flex-1">
          <InlineTextComposer
            value={mutation.value}
            onValueChange={(next) =>
              mutation.setValue(
                selectedTrack ? next.slice(0, MAX_SONGFESS_TEXT_LENGTH) : next,
              )
            }
            onSubmit={mutation.submit}
            pending={mutation.pending}
            placeholder={
              selectedTrack
                ? `Tulis pesan untuk lagu ${selectedTrack.title}…`
                : "Tulis pesan anonim…"
            }
            note={mutation.note}
            hasError={mutation.hasError}
          />
        </div>

        {music.playlist.length > 0 && !selectedTrack && (
          <div className="shrink-0 sm:pt-0.5">
            <button
              ref={pickerBtnRef}
              type="button"
              aria-expanded={pickerOpen}
              aria-haspopup="listbox"
              aria-label="Sematkan lagu (Songfess)"
              onClick={() => setPickerOpen((open) => !open)}
              className={cn(
                "motion-pressable inline-flex min-h-10 items-center gap-1.5 rounded-full px-3.5 text-caption1 font-semibold whitespace-nowrap transition-colors",
                pickerOpen
                  ? "border border-primary/35 bg-primary/14 text-primary-readable shadow-[inset_0_1px_0_rgb(255_255_255/0.6)]"
                  : "glass-pill-subtle text-muted hover:text-foreground",
              )}
            >
              <Music2 className="size-3.5" aria-hidden="true" />
              <span className="sm:hidden">Sematkan lagu (Songfess)</span>
              <span className="hidden sm:inline">Songfess</span>
            </button>

            <LiquidPopover
              open={pickerOpen && !selectedTrack}
              onClose={() => setPickerOpen(false)}
              anchorRef={pickerBtnRef}
              minWidth={264}
              maxHeight={224}
              role="listbox"
              ariaLabel="Pilih lagu untuk Songfess"
            >
              {music.playlist.map((track) => (
                <button
                  key={track.id}
                  type="button"
                  role="option"
                  aria-selected={false}
                  onClick={() => {
                    setSelectedTrackId(track.id);
                    setPickerOpen(false);
                    if (mutation.value.length > MAX_SONGFESS_TEXT_LENGTH) {
                      mutation.setValue(
                        mutation.value.slice(0, MAX_SONGFESS_TEXT_LENGTH),
                      );
                    }
                  }}
                  className="motion-pressable flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-foreground/[0.06] dark:hover:bg-white/[0.08]"
                >
                  <Music2
                    className="text-primary-readable size-3.75 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold">
                      {track.title}
                    </span>
                    {track.artist && (
                      <span className="text-muted block truncate text-caption2">
                        {track.artist}
                      </span>
                    )}
                  </span>
                </button>
              ))}
            </LiquidPopover>
          </div>
        )}
      </div>

      {selectedTrack && (
        <div>
          <div className="border-primary/28 bg-primary/12 text-primary-readable inline-flex max-w-full items-center gap-1.5 rounded-full border py-1 pl-2.5 pr-1.5 text-caption1 font-semibold shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]">
            <Music2 className="size-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {selectedTrack.title}
              {selectedTrack.artist ? ` — ${selectedTrack.artist}` : ""}
            </span>
            <button
              type="button"
              aria-label="Lepas lampiran lagu"
              onClick={() => setSelectedTrackId(null)}
              className="motion-pressable hover:bg-primary/15 grid size-5 shrink-0 place-items-center rounded-full"
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
