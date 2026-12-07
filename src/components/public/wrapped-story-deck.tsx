"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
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
import { SPRING_SHEET, TWEEN_FAST, useLiquidJelly } from "@/components/motion";
import { readRecentTriggerOrigin } from "@/components/motion/trigger-origin";
import { useMusic } from "@/components/public/music";
import { PrismaticDisplay } from "@/components/ui/prismatic-display";
import type { CommunityWrappedData } from "@/lib/wrapped";
import { cn } from "@/lib/utils/cn";

const CHAPTER_MS = 5500;

function shortBrandMark(name: string): string {
  const cleaned = name.trim();
  if (!cleaned) return "★";
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 1) return cleaned.slice(0, 4).toUpperCase();
  return words
    .slice(0, 4)
    .map((word) => word[0] ?? "")
    .join("")
    .toUpperCase();
}

type ChapterKey = "intro" | "stats" | "rhythm" | "vibes" | "outro";

const CHAPTER_BACKDROP: Record<ChapterKey, string> = {
  intro:
    "radial-gradient(85% 70% at 15% 18%, color-mix(in oklab, rgb(var(--primary)) 82%, #ff5e8a) 0%, transparent 62%), radial-gradient(80% 75% at 88% 82%, #4f46e5 0%, transparent 64%), linear-gradient(160deg, #1b0b18 0%, #0d0a1a 100%)",
  stats:
    "radial-gradient(80% 65% at 82% 16%, #2563eb 0%, transparent 60%), radial-gradient(85% 75% at 16% 85%, color-mix(in oklab, rgb(var(--accent)) 78%, #ec4899) 0%, transparent 65%), linear-gradient(155deg, #0b132b 0%, #160c28 100%)",
  rhythm:
    "radial-gradient(85% 70% at 22% 20%, #f97316 0%, transparent 58%), radial-gradient(80% 75% at 84% 78%, color-mix(in oklab, rgb(var(--primary)) 85%, #e11d48) 0%, transparent 62%), linear-gradient(160deg, #211012 0%, #140b1d 100%)",
  vibes:
    "radial-gradient(85% 70% at 18% 22%, #0d9488 0%, transparent 60%), radial-gradient(80% 70% at 82% 80%, #6366f1 0%, transparent 62%), linear-gradient(160deg, #071b1e 0%, #0e1026 100%)",
  outro:
    "radial-gradient(85% 70% at 50% 18%, color-mix(in oklab, rgb(var(--primary)) 85%, #fb7185) 0%, transparent 64%), radial-gradient(80% 75% at 80% 88%, #7c3aed 0%, transparent 65%), linear-gradient(160deg, #1a0c1c 0%, #0a0c18 100%)",
};

/**
 * Mode Story Deck layar penuh untuk Kilas Balik v2:
 * 5 bab sinematik penuh warna ala kilas balik tahunan/optik Replay dengan atmosfer unik
 * per bab, spektrum aktivitas bulanan, kolase foto, & sinkronisasi lagu Songfess.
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
  const stageRef = useRef<HTMLDivElement>(null);
  const [origin] = useState(() => readRecentTriggerOrigin());
  const music = useMusic();
  const [chapter, setChapter] = useState(0);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);

  const chapters: readonly ChapterKey[] = [
    "intro",
    "stats",
    "rhythm",
    ...(data.topSong || data.topMessage ? (["vibes"] as const) : []),
    "outro",
  ];

  const total = chapters.length;
  const activeKey: ChapterKey = chapters[chapter] ?? "intro";
  const isPlayingTopSong =
    Boolean(data.topSong) &&
    music.isPlaying &&
    music.currentTrack?.id === data.topSong?.id;
  const maxMonthTotal = Math.max(1, ...data.monthlyBars.map((item) => item.total));
  const collagePhotos = data.featuredMedia
    .filter((item) => item.type === "photo" && item.url)
    .slice(0, 4);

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

  const goPrev = useCallback(() => {
    setChapter((prev) => Math.max(0, prev - 1));
    setProgress(0);
  }, []);
  const goNext = useCallback(() => {
    if (chapter < total - 1) {
      setChapter((prev) => prev + 1);
      setProgress(0);
    } else {
      onClose();
    }
  }, [chapter, onClose, total]);

  const handleStageCommit = useCallback(
    (direction: "up" | "down" | "left" | "right") => {
      if (direction === "down") onClose();
      else if (direction === "left") goNext();
      else if (direction === "right") goPrev();
    },
    [goNext, goPrev, onClose],
  );

  const stageJelly = useLiquidJelly(stageRef, {
    axis: "both",
    allowUp: false,
    allowDown: true,
    allowLeft: true,
    allowRight: true,
    maxShiftX: 28,
    maxShiftY: 36,
    maxStretchX: 0.045,
    maxStretchY: 0.055,
    commitThresholdDownPx: 72,
    commitThresholdLeftPx: 52,
    commitThresholdRightPx: 52,
    onCommitPull: handleStageCommit,
  });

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
        className="fixed inset-0 bg-[#07070c]/82 backdrop-blur-2xl"
      />

      <m.div
        initial={{
          opacity: 0.01,
          scale: 0.86,
          x: origin.initialX,
          y: origin.initialY,
        }}
        animate={{ opacity: 1, scale: 1, x: 0, y: 0 }}
        exit={{
          opacity: 0,
          scale: 0.9,
          x: Math.round(origin.initialX * 0.6),
          y: Math.round(origin.initialY * 0.6) + 16,
        }}
        transition={SPRING_SHEET}
        style={{ transformOrigin: `${origin.originX} ${origin.originY}` }}
        className="relative z-10 h-dvh w-full max-w-md sm:h-[min(47rem,92dvh)]"
      >
        <m.div
          ref={stageRef}
          data-liquid-interactive
          data-pinching={stageJelly.pinching || undefined}
          {...stageJelly.handlers}
          className="relative flex h-full w-full touch-none select-none flex-col justify-between overflow-hidden p-5 text-white shadow-2xl transition-[background] duration-700 sm:rounded-[2.25rem] sm:border sm:border-white/25"
          style={{
            background: CHAPTER_BACKDROP[activeKey],
            x: stageJelly.motionValues.x,
            y: stageJelly.motionValues.y,
            scaleX: stageJelly.motionValues.scaleX,
            scaleY: stageJelly.motionValues.scaleY,
            transformOrigin: stageJelly.transformOrigin,
          }}
        >
        {/* Kolase foto asli situs di balik kaca saat bab penutup */}
        {activeKey === "outro" && collagePhotos.length > 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid grid-cols-2 grid-rows-2 gap-1 opacity-28 mix-blend-luminosity"
          >
            {collagePhotos.map((photo) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={photo.id}
                src={photo.url}
                alt=""
                className="h-full w-full object-cover"
              />
            ))}
          </div>
        )}

        {/* Scrim lembut + sorotan spekular kaca */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-linear-to-b from-black/22 via-transparent to-black/48"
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
                className="h-1 flex-1 overflow-hidden rounded-full bg-white/25"
              >
                <div
                  className="h-full origin-left bg-white shadow-[0_0_8px_rgba(255,255,255,0.65)]"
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
            <div className="media-badge inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold text-white">
              <Sparkles className="size-3.5" aria-hidden="true" />
              <span className="truncate">
                {siteName} · {data.periodLabel}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPaused((prev) => !prev)}
                aria-label={paused ? "Lanjutkan story" : "Jeda story"}
                className="media-badge motion-pressable grid size-9 place-items-center rounded-full text-white transition-colors hover:bg-white/25 focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {paused ? (
                  <Play className="size-4 fill-current" aria-hidden="true" />
                ) : (
                  <Pause className="size-4" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup mode story"
                className="media-badge motion-pressable grid size-9 place-items-center rounded-full text-white transition-colors hover:bg-white/25 focus:outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X className="size-4.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>

        {/* Konten chapter aktif (ketuk kiri/kanan, geser samping, atau tarik ke bawah untuk tutup) */}
        <div
          onClick={(event) => {
            if (stageJelly.isClickSuppressed()) return;
            if ((event.target as HTMLElement).closest("button, a")) return;
            const rect = event.currentTarget.getBoundingClientRect();
            const relX = (event.clientX - rect.left) / Math.max(1, rect.width);
            if (relX < 0.34) goPrev();
            else goNext();
          }}
          className="relative z-10 flex flex-1 cursor-pointer flex-col items-center justify-center py-6 text-center"
        >
          <AnimatePresence mode="popLayout" initial={false}>
            <m.div
              key={activeKey}
              initial={{ opacity: 0, y: 20, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.96 }}
              transition={SPRING_SHEET}
              className="w-full space-y-5"
            >
              {activeKey === "intro" && (
                <>
                  <PrismaticDisplay
                    text={data.year ? String(data.year) : shortBrandMark(siteName)}
                    label={`Kilas balik ${data.periodLabel}`}
                    size="lg"
                    className="border-white/25 bg-white/10 shadow-xl backdrop-blur-md"
                  />
                  <div>
                    <p className="text-caption1 font-bold tracking-widest text-white/80 uppercase">
                      Kilas Balik {data.periodLabel}
                    </p>
                    <h2 className="font-display mt-2 text-title1 font-extrabold leading-tight text-balance">
                      {data.year
                        ? `Jejak ${siteName} sepanjang ${data.year}`
                        : `Perjalanan bersama ${siteName}`}
                    </h2>
                    <p className="mx-auto mt-2 max-w-xs text-sm text-white/85">
                      {data.totals.media} momen galeri, {data.totals.members}{" "}
                      {memberPlural.toLocaleLowerCase()}, dan cerita yang terangkai bersama.
                    </p>
                  </div>
                </>
              )}

              {activeKey === "stats" && (
                <>
                  <div>
                    <p className="text-caption1 font-bold tracking-widest text-white/80 uppercase">
                      Dalam Angka
                    </p>
                    <h2 className="font-display mt-1 text-title2 font-extrabold">
                      Semua yang kita buat bersama
                    </h2>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-left">
                    {[
                      { label: "Momen Galeri", value: data.totals.media, accent: "from-sky-400/35 to-blue-500/10" },
                      { label: "Artikel Terbit", value: data.totals.posts, accent: "from-emerald-400/35 to-teal-500/10" },
                      { label: "Agenda", value: data.totals.events, accent: "from-amber-400/35 to-orange-500/10" },
                      { label: memberPlural, value: data.totals.members, accent: "from-pink-400/35 to-purple-500/10" },
                    ].map((tile) => (
                      <div
                        key={tile.label}
                        className={cn(
                          "rounded-2xl border border-white/25 bg-linear-to-br p-4 shadow-lg backdrop-blur-md",
                          tile.accent,
                        )}
                      >
                        <p className="font-display text-4xl font-extrabold tabular-nums">
                          {tile.value}
                        </p>
                        <p className="mt-1 text-xs font-semibold text-white/90">
                          {tile.label}
                        </p>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {activeKey === "rhythm" && (
                <>
                  <div>
                    <p className="text-caption1 font-bold tracking-widest text-white/80 uppercase">
                      Ritme Kebersamaan
                    </p>
                    <h2 className="font-display mt-1.5 text-3xl font-extrabold leading-tight">
                      {data.busiestMonth
                        ? `Puncak di ${data.busiestMonth.label}`
                        : "Aktivitas Sepanjang Tahun"}
                    </h2>
                    {data.busiestMonth && (
                      <p className="mt-1.5 text-sm text-white/90">
                        {data.busiestMonth.total} momen terekam pada bulan teramai.
                      </p>
                    )}
                  </div>

                  {/* Spektrum mini 12 bulan bercahaya */}
                  <div
                    aria-hidden="true"
                    className="mx-auto flex h-24 max-w-xs items-end justify-between gap-1.5 rounded-2xl border border-white/20 bg-white/10 px-4 py-3 backdrop-blur-md"
                  >
                    {data.monthlyBars.map((bucket) => {
                      const pct =
                        bucket.total > 0
                          ? Math.max(18, Math.round((bucket.total / maxMonthTotal) * 100))
                          : 8;
                      const isPeak = data.busiestMonth?.label === bucket.label;
                      return (
                        <div
                          key={bucket.monthIndex}
                          className="flex h-full flex-1 flex-col items-center justify-end gap-1"
                        >
                          <span
                            className={cn(
                              "w-full rounded-full transition-all",
                              isPeak
                                ? "bg-white shadow-[0_0_12px_rgba(255,255,255,0.85)]"
                                : bucket.total > 0
                                  ? "bg-white/65"
                                  : "bg-white/20",
                            )}
                            style={{ height: `${pct}%` }}
                          />
                        </div>
                      );
                    })}
                  </div>

                  {data.topCategories.length > 0 && (
                    <div className="flex flex-wrap justify-center gap-2">
                      {data.topCategories.slice(0, 4).map((cat) => (
                        <span
                          key={cat.name}
                          className="rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-xs font-semibold backdrop-blur-md"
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
                  <p className="text-caption1 font-bold tracking-widest text-white/80 uppercase">
                    Suara &amp; Nada Komunitas
                  </p>
                  {data.topMessage && (
                    <div className="rounded-3xl border border-white/25 bg-white/14 p-5 text-left shadow-xl backdrop-blur-md">
                      <p className="inline-flex items-center gap-1.5 text-caption2 font-bold tracking-wider text-pink-200 uppercase">
                        <Heart className="size-3.5 fill-current" aria-hidden="true" />
                        Pesan Terpopuler · {data.topMessage.likes} suka
                      </p>
                      <p className="font-display mt-2.5 text-lg font-bold leading-relaxed">
                        “{data.topMessage.text}”
                      </p>
                    </div>
                  )}
                  {data.topSong && (
                    <div className="flex items-center justify-between gap-3 rounded-3xl border border-white/25 bg-white/14 p-4 text-left shadow-xl backdrop-blur-md">
                      <div className="min-w-0">
                        <p className="text-caption2 font-bold tracking-wider text-cyan-200 uppercase">
                          Lagu Pengiring
                        </p>
                        <p className="font-display mt-0.5 truncate text-base font-bold">
                          {data.topSong.title}
                        </p>
                        {data.topSong.artist && (
                          <p className="truncate text-xs text-white/80">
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
                        className="gloss motion-pressable grid size-12 shrink-0 place-items-center rounded-full border border-white/85 bg-white text-black shadow-lg"
                      >
                        <Disc3
                          className="size-6 animate-spin"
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
                <div className="rounded-3xl border border-white/25 bg-black/32 p-6 shadow-2xl backdrop-blur-xl">
                  <p className="text-caption1 font-bold tracking-widest text-white/80 uppercase">
                    Terima Kasih
                  </p>
                  <h2 className="font-display mt-2 text-3xl font-extrabold leading-tight text-balance">
                    Terus merangkai cerita di {siteName}
                  </h2>
                  <p className="mt-2.5 text-sm leading-relaxed text-white/88">
                    Unduh Kartu Story atau Video Recap 9:16 untuk merayakan
                    perjalanan periode {data.periodLabel}.
                  </p>
                </div>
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
            className="media-badge motion-pressable inline-flex min-h-10 items-center gap-1 rounded-full px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/24 disabled:opacity-35"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Sebelumnya
          </button>
          <span className="text-caption1 font-semibold tabular-nums text-white/80">
            {chapter + 1} / {total}
          </span>
          <button
            type="button"
            onClick={goNext}
            className="gloss motion-pressable inline-flex min-h-10 items-center gap-1 rounded-full border border-white/85 bg-white px-5 py-2 text-xs font-bold text-[#0a0a0c] shadow-md transition-colors hover:bg-white/90"
          >
            {chapter < total - 1 ? "Lanjut" : "Selesai"}
            <ChevronRight className="size-4" aria-hidden="true" />
          </button>
        </footer>
        </m.div>
      </m.div>
    </dialog>
  );
}
