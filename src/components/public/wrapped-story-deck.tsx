"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import {
  ChevronLeft,
  ChevronRight,
  Disc3,
  Heart,
  Pause,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { SPRING_SHEET, TWEEN_FAST } from "@/components/motion";
import { useMusic } from "@/components/public/music";
import { PrismaticDisplay } from "@/components/ui/prismatic-display";
import type { CommunityWrappedData } from "@/lib/wrapped";
import { cn } from "@/lib/utils/cn";

const CHAPTER_MS = 5500;

/**
 * Mode Story Deck layar penuh untuk Kilas Balik v2:
 * 5 chapter vertikal/sinematik ala Spotify/Apple Replay dengan bilah progres
 * atas, tap kiri/kanan, tombol panah keyboard, & sinkronisasi lagu Songfess.
 */
export function WrappedStoryDeck({
  open,
  onClose,
  data,
  siteName,
  memberPlural,
}: {
  open: boolean;
  onClose: () => void;
  data: CommunityWrappedData;
  siteName: string;
  memberPlural: string;
}) {
  return (
    <AnimatePresence>
      {open && (
        <StoryDeckViewport
          key="wrapped-story-deck"
          onClose={onClose}
          data={data}
          siteName={siteName}
          memberPlural={memberPlural}
        />
      )}
    </AnimatePresence>
  );
}

function StoryDeckViewport({
  onClose,
  data,
  siteName,
  memberPlural,
}: {
  onClose: () => void;
  data: CommunityWrappedData;
  siteName: string;
  memberPlural: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const music = useMusic();
  const [chapter, setChapter] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const chapters = [
    "intro",
    "stats",
    "rhythm",
    ...(data.topSong || data.topMessage ? ["vibes"] : []),
    "outro",
  ] as const;

  const total = chapters.length;
  const activeKey = chapters[chapter] ?? "intro";
  const isPlayingTopSong =
    Boolean(data.topSong) &&
    music.isPlaying &&
    music.currentTrack?.id === data.topSong?.id;

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, []);

  useEffect(() => {
    if (paused) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      setProgress(Math.min(1, elapsed / CHAPTER_MS));
      if (elapsed >= CHAPTER_MS) {
        if (chapter < total - 1) {
          setChapter((prev) => prev + 1);
          setProgress(0);
        } else {
          setPaused(true);
          setProgress(1);
        }
      }
    }, 60);
    return () => window.clearInterval(timer);
  }, [chapter, paused, total]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        setChapter((prev) => Math.min(total - 1, prev + 1));
        setProgress(0);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        setChapter((prev) => Math.max(0, prev - 1));
        setProgress(0);
      } else if (event.key === " ") {
        event.preventDefault();
        setPaused((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [total]);

  const goPrev = () => {
    setChapter((prev) => Math.max(0, prev - 1));
    setProgress(0);
  };
  const goNext = () => {
    if (chapter < total - 1) {
      setChapter((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Story Kilas Balik ${data.periodLabel}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="fixed inset-0 m-0 hidden h-dvh max-h-none w-full max-w-none items-center justify-center overflow-hidden bg-transparent p-0 text-white backdrop:bg-transparent open:flex sm:p-4"
    >
      <m.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={TWEEN_FAST}
        onClick={onClose}
        aria-hidden="true"
        className="fixed inset-0 bg-[#050508]/92 backdrop-blur-2xl"
      />

      <m.div
        initial={{ opacity: 0, scale: 0.94, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.94, y: 24 }}
        transition={SPRING_SHEET}
        className="liquid-gradient spatial-grid relative z-10 flex h-dvh w-full max-w-md flex-col justify-between overflow-hidden bg-[#0a0a0f] p-5 text-white shadow-2xl sm:h-[min(46rem,92dvh)] sm:rounded-[2.25rem] sm:border sm:border-white/20"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/45 via-black/45 to-black/75"
        />

        {/* Bar progres atas per chapter */}
        <header
          className="relative z-20 space-y-3"
          style={{ paddingTop: "max(0.25rem, var(--safe-top))" }}
        >
          <div className="flex gap-1.5" aria-hidden="true">
            {chapters.map((key, idx) => (
              <div
                key={key}
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/20"
              >
                <div
                  className="h-full origin-left bg-white"
                  style={{
                    transform: `scaleX(${
                      idx < chapter ? 1 : idx === chapter ? progress : 0
                    })`,
                  }}
                />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-white/85">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span>
                {siteName} · {data.periodLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((prev) => !prev)}
                aria-label={paused ? "Lanjutkan story" : "Jeda story"}
                className="grid size-8 place-items-center rounded-full bg-white/15 backdrop-blur-md hover:bg-white/25"
              >
                {paused ? (
                  <Play className="size-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Pause className="size-3.5" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup mode story"
                className="grid size-8 place-items-center rounded-full bg-white/15 backdrop-blur-md hover:bg-white/25"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Konten chapter aktif */}
        <div className="relative z-10 flex flex-1 flex-col items-center justify-center py-6 text-center">
          <AnimatePresence mode="wait">
            <m.div
              key={activeKey}
              initial={{ opacity: 0, y: 18, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, scale: 0.97 }}
              transition={SPRING_SHEET}
              className="w-full space-y-5"
            >
              {activeKey === "intro" && (
                <>
                  <PrismaticDisplay
                    text={data.year ? String(data.year) : "★"}
                    label={`Kilas balik ${data.periodLabel}`}
                    size="lg"
                    className="border-white/20 bg-black/25"
                  />
                  <div>
                    <p className="text-caption1 font-bold uppercase tracking-[0.2em] text-white/75">
                      Kilas Balik Komunitas
                    </p>
                    <h2 className="font-display mt-2 text-2xl font-bold leading-tight">
                      {data.year
                        ? `Jejak ${siteName} sepanjang ${data.year}`
                        : `Perjalanan bersama ${siteName}`}
                    </h2>
                  </div>
                </>
              )}

              {activeKey === "stats" && (
                <>
                  <p className="text-caption1 font-bold uppercase tracking-[0.2em] text-white/75">
                    Angka Bersama
                  </p>
                  <div className="grid grid-cols-2 gap-3 text-left">
                    {[
                      { label: "Momen Galeri", value: data.totals.media },
                      { label: "Artikel Terbit", value: data.totals.posts },
                      { label: "Agenda", value: data.totals.events },
                      { label: memberPlural, value: data.totals.members },
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className="rounded-2xl border border-white/20 bg-white/10 p-4 backdrop-blur-md"
                      >
                        <p className="font-display text-3xl font-extrabold tabular-nums">
                          {tile.value}
                        </p>
                        <p className="mt-1 text-xs font-medium text-white/80">
                          {tile.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeKey === "rhythm" && (
                <>
                  <p className="text-caption1 font-bold uppercase tracking-[0.2em] text-white/75">
                    Ritme Kebersamaan
                  </p>
                  <h2 className="font-display text-3xl font-extrabold">
                    {data.busiestMonth
                      ? `Puncak di ${data.busiestMonth.label}`
                      : "Aktivitas Sepanjang Tahun"}
                  </h2>
                  {data.busiestMonth && (
                    <p className="text-sm text-white/85">
                      {data.busiestMonth.total} momen terekam dalam satu bulan teramai.
                    </p>
                  )}
                  {data.topCategories.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2 pt-2">
                      {data.topCategories.slice(0, 4).map((cat) => (
                        <span
                          key={cat.name}
                          className="rounded-full border border-white/25 bg-white/12 px-3 py-1 text-xs font-semibold backdrop-blur-md"
                        >
                          {cat.name} · {cat.count}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              {activeKey === "vibes" && (
                <div className="space-y-4">
                  {data.topMessage && (
                    <div className="rounded-2xl border border-white/20 bg-white/10 p-4 text-left backdrop-blur-md">
                      <p className="inline-flex items-center gap-1 text-caption2 font-bold uppercase tracking-wider text-pink-200">
                        <Heart className="size-3 fill-current" aria-hidden="true" />
                        Pesan Terpopuler ({data.topMessage.likes} suka)
                      </p>
                      <p className="font-display mt-2 text-base font-semibold leading-relaxed">
                        “{data.topMessage.text}”
                      </p>
                    </div>
                  )}
                  {data.topSong && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/20 bg-white/12 p-4 text-left backdrop-blur-md">
                      <div className="min-w-0">
                        <p className="text-caption2 font-bold uppercase tracking-wider text-white/70">
                          Lagu Pengiring
                        </p>
                        <p className="font-display truncate text-base font-bold">
                          {data.topSong.title}
                        </p>
                        {data.topSong.artist && (
                          <p className="truncate text-xs text-white/75">
                            {data.topSong.artist}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          if (isPlayingTopSong) void music.togglePlayback();
                          else void music.playTrackById(data.topSong!.id);
                        }}
                        aria-label={isPlayingTopSong ? "Jeda lagu" : "Putar lagu"}
                        className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-black shadow-md"
                      >
                        <Disc3
                          className={cn("size-5 animate-spin")}
                          style={{
                            animationDuration: "5s",
                            animationPlayState: isPlayingTopSong ? "running" : "paused",
                          }}
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  )}
                </div>
              )}

              {activeKey === "outro" && (
                <>
                  <p className="text-caption1 font-bold uppercase tracking-[0.2em] text-white/75">
                    Terima Kasih
                  </p>
                  <h2 className="font-display text-3xl font-extrabold leading-tight">
                    Terus merangkai cerita di {siteName}
                  </h2>
                  <p className="text-sm text-white/80">
                    Bagikan Kartu Story atau Video Recap 9:16 untuk merayakan
                    kebersamaan periode {data.periodLabel}.
                  </p>
                </>
              )}
            </m.div>
          </AnimatePresence>
        </div>

        {/* Kontrol navigasi kiri/kanan */}
        <footer
          className="relative z-20 flex items-center justify-between gap-3"
          style={{ paddingBottom: "max(0.25rem, var(--safe-bottom))" }}
        >
          <button
            type="button"
            disabled={chapter === 0}
            onClick={goPrev}
            aria-label="Bab sebelumnya"
            className="inline-flex items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3.5 py-2 text-xs font-semibold backdrop-blur-md hover:bg-white/20 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Sebelumnya
          </button>
          <span className="text-caption2 font-semibold tabular-nums text-white/70">
            {chapter + 1} / {total}
          </span>
          <button
            type="button"
            onClick={goNext}
            className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-xs font-bold text-[#0a0a0c] hover:bg-white/90"
          >
            {chapter < total - 1 ? "Lanjut" : "Selesai"}
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </footer>
      </m.div>
    </dialog>
  );
}
