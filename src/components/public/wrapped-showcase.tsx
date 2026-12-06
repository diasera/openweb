"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import type { Route } from "next";
import { useRouter } from "next/navigation";
import * as m from "motion/react-m";
import {
  ArrowUpRight,
  BookImage,
  CalendarDays,
  Disc3,
  Film,
  Heart,
  Images,
  LoaderCircle,
  MessageSquareHeart,
  Newspaper,
  Pause,
  Play,
  Sparkles,
  TrendingUp,
  UsersRound,
} from "lucide-react";
import {
  KineticWords,
  MotionLink,
  blurDelay,
  listReveal,
  useLiquidScrub,
} from "@/components/motion";
import { useMusic } from "@/components/public/music";
import { StoryShareButton } from "@/components/public/story-share-button";
import { WrappedStoryDeck } from "@/components/public/wrapped-story-deck";
import { Avatar } from "@/components/ui/avatar";
import { cardClass } from "@/components/ui/card";
import { CountUp } from "@/components/ui/count-up";
import { EmptyState } from "@/components/ui/empty-state";
import { MediaPreview } from "@/components/ui/media-preview";
import { PrismaticDisplay } from "@/components/ui/prismatic-display";
import { SectionHeader } from "@/components/ui/section-header";
import { useToast } from "@/components/ui/toast";
import type { CommunityWrappedData } from "@/lib/wrapped";
import { buildQueryHref } from "@/lib/utils/url";
import { cn } from "@/lib/utils/cn";

/**
 * Antarmuka interaktif Kilas Balik Komunitas: pemilih periode tahun,
 * kartu statistik beranimasi, grafik batang 12 bulan murni CSS, sorotan
 * kategori/album/anggota/pesan, tombol putar Songfess langsung ke Dynamic
 * Island, serta ekspor Kartu Story 9:16.
 */
export function WrappedShowcase({
  data,
  siteName,
  memberPlural,
}: {
  data: CommunityWrappedData;
  siteName: string;
  memberPlural: string;
}) {
  const router = useRouter();
  const music = useMusic();
  const { toast } = useToast();
  const yearTrackRef = useRef<HTMLDivElement>(null);
  const [storyDeckOpen, setStoryDeckOpen] = useState(false);
  const [exportingVideo, setExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [selectedMonthIdx, setSelectedMonthIdx] = useState<number | null>(null);
  const maxMonth = Math.max(1, ...data.monthlyBars.map((m) => m.total));
  const maxCat = Math.max(1, ...data.topCategories.map((c) => c.count));

  const yearOptions = useMemo(
    () => [
      { key: "all", label: "Sepanjang Masa", href: "/kilas-balik", active: data.year === null },
      ...data.availableYears.map((yr) => ({
        key: String(yr),
        label: String(yr),
        href: `/kilas-balik?tahun=${yr}`,
        active: data.year === yr,
      })),
    ],
    [data.availableYears, data.year],
  );
  const activeYearIndex = Math.max(
    0,
    yearOptions.findIndex((opt) => opt.active),
  );
  const handleYearCommit = useCallback(
    (index: number) => {
      const target = yearOptions[index];
      if (target) router.push(target.href as Route);
    },
    [router, yearOptions],
  );
  const yearScrub = useLiquidScrub(yearTrackRef, {
    activeIndex: activeYearIndex,
    itemSelector: "[data-year-index]",
    onCommit: handleYearCommit,
    disabled: data.availableYears.length === 0,
    measureKey: `${yearOptions.length}:${data.year ?? "all"}`,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  async function handleExportVideo() {
    if (exportingVideo) return;
    setExportingVideo(true);
    setVideoProgress(0);
    try {
      const { exportWrappedVideoRecap } = await import(
        "@/lib/story-card/video-recap"
      );
      const result = await exportWrappedVideoRecap({
        data,
        siteName,
        memberPlural,
        onProgress: setVideoProgress,
      });
      toast.success(`Video Recap 9:16 (${result.ext.toUpperCase()}) diunduh`, {
        description: "Siap dibagikan ke Instagram Story, Reels, atau WhatsApp Status.",
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Gagal mengekspor Video Recap 9:16.",
      );
    } finally {
      setExportingVideo(false);
      setVideoProgress(0);
    }
  }

  const isEmpty =
    data.totals.media === 0 &&
    data.totals.posts === 0 &&
    data.totals.events === 0 &&
    data.totals.messages === 0;

  const headline = data.year
    ? `Jejak ${siteName} sepanjang ${data.year}`
    : `Perjalanan bersama ${siteName}`;

  const highlightText = data.busiestMonth
    ? `Bulan paling ramai: ${data.busiestMonth.label} (${data.busiestMonth.total} momen)`
    : data.topAlbum
      ? `Album terpadat: ${data.topAlbum.title} (${data.topAlbum.mediaCount} media)`
      : null;

  const statTiles = [
    {
      label: "Momen Galeri",
      value: data.totals.media,
      sub:
        data.totals.videos > 0
          ? `${data.totals.photos} foto · ${data.totals.videos} video`
          : data.totals.albums > 0
            ? `${data.totals.photos} foto · ${data.totals.albums} album`
            : `${data.totals.photos} foto terbit`,
      icon: Images,
      tone: "bg-tone-blue/15 text-tone-blue-text",
    },
    {
      label: "Artikel Terbit",
      value: data.totals.posts,
      sub:
        data.totals.posts > 0
          ? "Tulisan & dokumentasi publik"
          : "Belum ada artikel terbit",
      icon: Newspaper,
      tone: "bg-tone-teal/15 text-tone-teal-text",
    },
    {
      label: "Agenda Kegiatan",
      value: data.totals.events,
      sub:
        data.totals.events > 0
          ? "Pertemuan & kegiatan tercatat"
          : "Belum ada agenda tercatat",
      icon: CalendarDays,
      tone: "bg-tone-orange/15 text-tone-orange-text",
    },
    {
      label: "Pesan & Apresiasi",
      value: data.totals.messages,
      sub: `${data.totals.totalLikes} suka · ${data.totals.members} ${memberPlural.toLocaleLowerCase()}`,
      icon: MessageSquareHeart,
      tone: "bg-tone-purple/15 text-tone-purple-text",
    },
  ];

  const isPlayingTopSong =
    Boolean(data.topSong) &&
    music.isPlaying &&
    music.currentTrack?.id === data.topSong?.id;

  return (
    <div className="space-y-8">
      {/* Hero Kilas Balik + Filter Tahun + Tombol Story */}
      <section
        aria-labelledby="wrapped-title"
        className={cardClass("elevated", "relative overflow-hidden rounded-[2rem]")}
      >
        <div
          aria-hidden="true"
          className="liquid-gradient grain absolute inset-0 opacity-95"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-linear-to-b from-black/30 via-black/45 to-black/70"
        />

        <div className="relative z-10 px-5 py-8 text-center text-white sm:px-10 sm:py-11">
          <div className="motion-blur-in inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-caption1 font-semibold backdrop-blur-md">
            <Sparkles className="size-3.5" aria-hidden="true" />
            <span>Kilas Balik · {data.periodLabel}</span>
          </div>

          {data.year && (
            <div className="mx-auto mt-4 max-w-xs">
              <PrismaticDisplay
                text={String(data.year)}
                label={`Tahun ${data.year}`}
                size="md"
                className="border-white/20 bg-black/20 py-4"
              />
            </div>
          )}

          <h1
            id="wrapped-title"
            className="font-display mx-auto mt-3 max-w-xl text-title1 font-bold tracking-tight text-balance sm:text-large-title"
          >
            <KineticWords text={headline} />
          </h1>

          {highlightText && (
            <p
              className="motion-blur-in mx-auto mt-2.5 max-w-md text-subhead text-white/85"
              style={blurDelay(200)}
            >
              {highlightText}
            </p>
          )}

          {/* Filter Periode berbasis Liquid Glass Scrubber iOS 26 */}
          {data.availableYears.length > 0 && (
            <nav
              aria-label="Pilih periode kilas balik"
              className="motion-blur-in no-scrollbar mt-5 flex justify-center overflow-x-auto py-1"
              style={blurDelay(260)}
            >
              <m.div
                ref={yearTrackRef}
                data-liquid-interactive
                data-scrubbing={yearScrub.dragging || undefined}
                data-lifted={yearScrub.lifted || undefined}
                {...yearScrub.handlers}
                style={{
                  x: yearScrub.containerMotion.x,
                  y: yearScrub.containerMotion.y,
                  scaleX: yearScrub.containerMotion.scaleX,
                  scaleY: yearScrub.containerMotion.scaleY,
                  transformOrigin: yearScrub.containerOrigin,
                }}
                className="relative inline-flex w-max touch-pan-y select-none items-center gap-0.5 overflow-visible rounded-full border border-white/25 bg-black/22 p-1 backdrop-blur-md"
              >
                {yearScrub.ready && (
                  <m.span
                    aria-hidden="true"
                    data-dragging={yearScrub.dragging ? "true" : "false"}
                    data-lifted={yearScrub.lifted ? "true" : "false"}
                    className={cn(
                      "pointer-events-none absolute left-0 top-0 rounded-full bg-white shadow-[0_6px_18px_-4px_rgb(0_0_0/0.35),inset_0_1px_0_#fff]",
                      yearScrub.lifted ? "z-20" : "z-0",
                    )}
                    style={{
                      x: yearScrub.motionValues.x,
                      y: yearScrub.motionValues.y,
                      width: yearScrub.motionValues.width,
                      height: yearScrub.motionValues.height,
                      scaleX: yearScrub.motionValues.scaleX,
                      scaleY: yearScrub.motionValues.scaleY,
                    }}
                  />
                )}

                {yearOptions.map((opt, idx) => {
                  const highlighted = !yearScrub.lifted && yearScrub.previewIndex === idx;
                  return (
                    <MotionLink
                      key={opt.key}
                      href={opt.href}
                      draggable={false}
                      data-year-index={idx}
                      aria-current={opt.active ? "page" : undefined}
                      className={cn(
                        "motion-pressable relative z-10 inline-flex min-h-8 touch-pan-y select-none items-center rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums transition-colors",
                        highlighted ? "text-[#0a0a0c]" : "text-white/90 hover:text-white",
                      )}
                    >
                      <span className="relative z-10">{opt.label}</span>
                    </MotionLink>
                  );
                })}

                {yearScrub.ready && (
                  <m.div
                    aria-hidden="true"
                    style={{ clipPath: yearScrub.loupeClipPath }}
                    className={cn(
                      "pointer-events-none absolute inset-0 z-30 inline-flex items-center gap-0.5 p-1 transition-opacity duration-150",
                      yearScrub.lifted ? "opacity-100" : "opacity-0",
                    )}
                  >
                    {yearOptions.map((opt) => (
                      <span
                        key={`year-loupe-${opt.key}`}
                        className="inline-flex min-h-8 items-center rounded-full px-3.5 py-1 text-xs font-semibold tabular-nums text-[#0a0a0c]"
                      >
                        <span className="inline-block origin-center scale-[1.08]">
                          {opt.label}
                        </span>
                      </span>
                    ))}
                  </m.div>
                )}
              </m.div>
            </nav>
          )}

          {!isEmpty && (
            <div
              className="motion-blur-in mt-5 flex flex-wrap items-center justify-center gap-2"
              style={blurDelay(320)}
            >
              <button
                type="button"
                onClick={() => setStoryDeckOpen(true)}
                className="motion-pressable inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-[#0a0a0c] shadow-md hover:bg-white/92"
              >
                <Play className="size-3.5 fill-current" aria-hidden="true" />
                Putar Mode Story
              </button>
              <StoryShareButton
                variant="outlineSm"
                label="Kartu Story 9:16"
                className="h-10 border-white/30 bg-white/15 px-4 text-white hover:bg-white/25"
                spec={{
                  kind: "wrapped",
                  siteName,
                  periodLabel: data.periodLabel,
                  headline,
                  stats: [
                    { label: "Momen Galeri", value: String(data.totals.media) },
                    { label: "Artikel Terbit", value: String(data.totals.posts) },
                    { label: "Agenda", value: String(data.totals.events) },
                    { label: "Pesan & Suka", value: String(data.totals.totalLikes || data.totals.messages) },
                  ],
                  highlight: highlightText,
                  filename: `kilas-balik-${data.year ?? "semua"}`,
                }}
              />
              <button
                type="button"
                disabled={exportingVideo}
                onClick={() => void handleExportVideo()}
                className="glass-button motion-pressable inline-flex h-10 items-center gap-1.5 rounded-full border-white/30 bg-white/15 px-4 text-xs font-semibold text-white hover:bg-white/25 disabled:opacity-60"
              >
                {exportingVideo ? (
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Film className="size-3.5" aria-hidden="true" />
                )}
                {exportingVideo
                  ? `Merekam ${Math.round(videoProgress * 100)}%…`
                  : "Video Recap 9:16"}
              </button>
            </div>
          )}
        </div>
      </section>

      {isEmpty ? (
        <EmptyState
          icon={<Sparkles className="h-8 w-8" />}
          title="Belum ada catatan pada periode ini"
          description="Saat foto, artikel, agenda, dan pesan terkumpul, rangkuman perjalanan komunitas akan terangkai otomatis di sini."
        />
      ) : (
        <>
          {/* Ringkasan Angka 4 Ubin */}
          <section aria-label="Ringkasan statistik">
            <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {statTiles.map((tile, index) => {
                const Icon = tile.icon;
                const reveal = listReveal(index);
                return (
                  <div
                    key={tile.label}
                    style={reveal.style}
                    className={cn(
                      cardClass("elevated", "flex flex-col justify-between p-4"),
                      reveal.className,
                    )}
                  >
                    <dt className="flex min-h-8 items-center justify-between gap-2">
                      <span className="text-muted text-caption1 font-semibold leading-tight">
                        {tile.label}
                      </span>
                      <span
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-xl",
                          tile.tone,
                        )}
                        aria-hidden="true"
                      >
                        <Icon className="size-4" />
                      </span>
                    </dt>
                    <dd className="mt-3 flex flex-1 flex-col justify-between">
                      <div className="font-display text-title1 font-bold tabular-nums leading-none">
                        <CountUp value={tile.value} />
                      </div>
                      <p className="text-muted mt-2 line-clamp-2 text-caption2 leading-snug">
                        {tile.sub}
                      </p>
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>

          {/* Grafik Ritme 12 Bulan (Murni CSS) */}
          <section
            aria-labelledby="wrapped-rhythm"
            className={cardClass("elevated", "space-y-4 p-5")}
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="text-muted text-caption2 font-bold uppercase tracking-wider">
                  Ritme Kebersamaan
                </p>
                <h2
                  id="wrapped-rhythm"
                  className="font-display mt-0.5 flex items-center gap-2 text-title3 font-bold"
                >
                  <TrendingUp
                    className="text-primary-readable size-4.5"
                    aria-hidden="true"
                  />
                  Aktivitas per Bulan
                </h2>
              </div>
              {data.busiestMonth && (
                <span className="bg-primary/12 text-primary-readable rounded-full px-3 py-1 text-caption1 font-semibold">
                  Puncak: {data.busiestMonth.label} ({data.busiestMonth.total})
                </span>
              )}
            </div>

            <div
              role="group"
              aria-label={`Distribusi aktivitas 12 bulan untuk ${data.periodLabel}`}
              className="grid h-44 grid-cols-12 items-end gap-1.5 pt-4 sm:gap-2.5"
            >
              {data.monthlyBars.map((bar, barIdx) => {
                const pct =
                  bar.total === 0
                    ? 6
                    : Math.max(14, Math.round((bar.total / maxMonth) * 100));
                const isPeak =
                  data.busiestMonth?.label === bar.label && bar.total > 0;
                const isSelected = selectedMonthIdx === barIdx;

                return (
                  <button
                    key={bar.label}
                    type="button"
                    aria-pressed={isSelected}
                    aria-label={`${bar.label}: ${bar.total} aktivitas (${bar.media} media, ${bar.posts} artikel, ${bar.events} agenda)`}
                    onClick={() =>
                      setSelectedMonthIdx((prev) => (prev === barIdx ? null : barIdx))
                    }
                    className="group flex h-full flex-col items-center justify-end gap-1.5 rounded-lg focus-visible:outline-2 focus-visible:outline-primary-readable"
                  >
                    <span
                      className={cn(
                        "text-[0.65rem] font-semibold tabular-nums",
                        bar.total > 0 ? "text-foreground" : "text-muted/50",
                      )}
                    >
                      {bar.total > 0 ? bar.total : ""}
                    </span>
                    <div className="flex w-full flex-1 items-end">
                      <div
                        style={{ height: `${pct}%` }}
                        className={cn(
                          "w-full origin-bottom rounded-t-lg transition-all duration-500",
                          bar.total === 0
                            ? "bg-foreground/[0.06] dark:bg-white/[0.08]"
                            : isPeak || isSelected
                              ? "gloss bg-primary shadow-sm"
                              : "bg-primary/45 group-hover:bg-primary/70",
                        )}
                      />
                    </div>
                    <span
                      className={cn(
                        "text-[0.65rem] font-medium",
                        isSelected ? "text-primary-readable font-bold" : "text-muted",
                      )}
                    >
                      {bar.label}
                    </span>
                  </button>
                );
              })}
            </div>
            {selectedMonthIdx !== null && data.monthlyBars[selectedMonthIdx] && (
              <div className="glass-well flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2 text-xs">
                <span className="font-semibold">
                  {data.monthlyBars[selectedMonthIdx]!.label} ·{" "}
                  {data.monthlyBars[selectedMonthIdx]!.total} momen
                </span>
                <span className="text-muted tabular-nums">
                  {data.monthlyBars[selectedMonthIdx]!.media} media ·{" "}
                  {data.monthlyBars[selectedMonthIdx]!.posts} artikel ·{" "}
                  {data.monthlyBars[selectedMonthIdx]!.events} agenda
                </span>
              </div>
            )}
          </section>

          {/* Grid Sorotan Bento */}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Kategori Teraktif */}
            {data.topCategories.length > 0 && (
              <section
                aria-labelledby="wrapped-categories"
                className={cardClass("elevated", "space-y-3.5 p-5")}
              >
                <h2
                  id="wrapped-categories"
                  className="font-display text-base font-bold"
                >
                  Topik &amp; Kategori Teraktif
                </h2>
                <ul className="space-y-2.5">
                  {data.topCategories.map((cat) => {
                    const widthPct = Math.max(
                      12,
                      Math.round((cat.count / maxCat) * 100),
                    );
                    return (
                      <li key={cat.name}>
                        <MotionLink
                          href={buildQueryHref("/galeri", { category: cat.name })}
                          className="group block space-y-1 rounded-lg py-0.5 transition-opacity hover:opacity-90"
                        >
                          <div className="flex items-center justify-between text-xs font-semibold">
                            <span className="group-hover:text-primary-readable truncate transition-colors">
                              {cat.name}
                            </span>
                            <span className="text-muted tabular-nums">
                              {cat.count} karya
                            </span>
                          </div>
                          <div className="glass-well h-2 overflow-hidden rounded-full border-0">
                            <div
                              className="bg-primary h-full rounded-full"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </MotionLink>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Lagu / Songfess Favorit */}
            {data.topSong && (
              <section
                aria-labelledby="wrapped-song"
                className={cardClass(
                  "elevated",
                  "flex flex-col justify-between gap-4 p-5",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-primary-readable text-caption2 font-bold uppercase tracking-wider">
                      {data.topSong.isSongfess
                        ? "Songfess Terfavorit"
                        : "Lagu Pengiring Komunitas"}
                    </p>
                    <h2
                      id="wrapped-song"
                      className="font-display mt-1 text-lg font-bold leading-snug"
                    >
                      {data.topSong.title}
                    </h2>
                    {data.topSong.artist && (
                      <p className="text-muted text-sm">{data.topSong.artist}</p>
                    )}
                  </div>
                  <span
                    className="gloss bg-primary text-primary-foreground grid size-12 shrink-0 animate-spin place-items-center rounded-2xl"
                    style={{
                      animationDuration: "6s",
                      animationPlayState: isPlayingTopSong ? "running" : "paused",
                    }}
                    aria-hidden="true"
                  >
                    <Disc3 className="size-6" />
                  </span>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <span className="text-muted text-xs">
                    {data.topSong.isSongfess
                      ? `Disematkan di ${data.topSong.mentions} pesan anonim`
                      : "Putar langsung di Dynamic Island"}
                  </span>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        if (isPlayingTopSong) {
                          await music.togglePlayback();
                        } else {
                          await music.playTrackById(data.topSong!.id);
                        }
                      } catch {
                        toast.error("Lagu belum dapat diputar di perangkat ini.");
                      }
                    }}
                    className="motion-pressable gloss bg-primary text-primary-foreground inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-semibold"
                  >
                    {isPlayingTopSong ? (
                      <Pause className="size-3.5 fill-current" aria-hidden="true" />
                    ) : (
                      <Play className="size-3.5 fill-current" aria-hidden="true" />
                    )}
                    {isPlayingTopSong ? "Jeda Lagu" : "Putar Lagu"}
                  </button>
                </div>
              </section>
            )}

            {/* Pesan Anonim Terpopuler */}
            {data.topMessage && (
              <section
                aria-labelledby="wrapped-message"
                className={cardClass(
                  "elevated",
                  "flex flex-col justify-between gap-4 p-5",
                )}
              >
                <div>
                  <p className="text-primary-readable text-caption2 font-bold uppercase tracking-wider">
                    Pesan Paling Disukai
                  </p>
                  <blockquote
                    id="wrapped-message"
                    className="font-display mt-2 text-base font-semibold leading-relaxed"
                  >
                    “{data.topMessage.text}”
                  </blockquote>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-tone-pink-text inline-flex items-center gap-1 font-semibold">
                    <Heart className="size-3.5 fill-current" aria-hidden="true" />
                    {data.topMessage.likes} suka
                  </span>
                  <MotionLink
                    href="/pesan"
                    className="text-primary-readable inline-flex items-center gap-0.5 font-semibold hover:underline"
                  >
                    Buka papan pesan
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </MotionLink>
                </div>
              </section>
            )}

            {/* Album Terpadat */}
            {data.topAlbum && (
              <MotionLink
                href={`/album/${data.topAlbum.slug}`}
                className={cardClass(
                  "interactive",
                  "group flex flex-col justify-between gap-4 p-5",
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-primary-readable text-caption2 font-bold uppercase tracking-wider">
                      Album Terpadat
                    </p>
                    <h2 className="font-display mt-1 text-lg font-bold">
                      {data.topAlbum.title}
                    </h2>
                    <p className="text-muted mt-0.5 text-xs">
                      {data.topAlbum.mediaCount} foto &amp; video terkurasi
                    </p>
                  </div>
                  <span
                    className="bg-tone-indigo/15 text-tone-indigo-text grid size-11 shrink-0 place-items-center rounded-2xl"
                    aria-hidden="true"
                  >
                    <BookImage className="size-5" />
                  </span>
                </div>
                <span className="text-primary-readable inline-flex items-center gap-1 text-xs font-semibold">
                  Jelajahi album
                  <ArrowUpRight
                    className="size-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </span>
              </MotionLink>
            )}
          </div>

          {/* Anggota Paling Sering Disapa */}
          {data.spotlightMembers.length > 0 && (
            <section aria-labelledby="wrapped-members" className="space-y-3">
              <SectionHeader
                id="wrapped-members"
                eyebrow="Sorotan"
                title={`${memberPlural} yang paling sering terekam`}
                action={
                  <MotionLink
                    href="/anggota"
                    className="text-primary-readable inline-flex items-center gap-1 text-xs font-semibold hover:underline"
                  >
                    <UsersRound className="size-3.5" aria-hidden="true" />
                    Semua
                  </MotionLink>
                }
              />
              <div
                className={cn(
                  "grid gap-3",
                  data.spotlightMembers.length === 1
                    ? "sm:grid-cols-1 max-w-md"
                    : data.spotlightMembers.length === 2
                      ? "sm:grid-cols-2"
                      : "sm:grid-cols-2 lg:grid-cols-3",
                )}
              >
                {data.spotlightMembers.map((member, index) => (
                  <MotionLink
                    key={member.id}
                    href={`/profil/${member.slug}`}
                    className={cardClass(
                      "interactive",
                      "flex items-center gap-3 p-3",
                    )}
                  >
                    <span className="text-muted w-5 shrink-0 text-center font-mono text-xs font-bold">
                      #{index + 1}
                    </span>
                    <Avatar
                      name={member.name}
                      src={member.photoUrl}
                      size={44}
                      ring={member.isCore}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">
                        {member.name}
                      </p>
                      <p className="text-muted truncate text-caption1">
                        {member.mentions} momen tercatat
                      </p>
                    </div>
                  </MotionLink>
                ))}
              </div>
            </section>
          )}

          {/* Cuplikan Visual */}
          {data.featuredMedia.length > 0 && (
            <section aria-labelledby="wrapped-visuals" className="space-y-3">
              <SectionHeader
                id="wrapped-visuals"
                eyebrow="Dokumentasi"
                title="Cuplikan momen"
                action={
                  <MotionLink
                    href="/galeri"
                    className="text-primary-readable text-xs font-semibold hover:underline"
                  >
                    Lihat galeri →
                  </MotionLink>
                }
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {data.featuredMedia.map((item) => (
                  <MotionLink
                    key={item.id}
                    href={`/pin/${item.id}`}
                    className={cardClass(
                      "interactive",
                      "group relative aspect-[4/5] overflow-hidden",
                    )}
                  >
                    <MediaPreview
                      media={{ type: item.type, url: item.url }}
                      alt={item.title ?? "Momen galeri"}
                      sizes="(max-width: 640px) 50vw, 240px"
                      seed={item.id}
                      className="motion-media-image"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-linear-to-t from-black/75 via-black/30 to-transparent p-2.5 text-white">
                      <p className="truncate text-xs font-semibold">
                        {item.title || item.category || "Momen bersama"}
                      </p>
                    </div>
                  </MotionLink>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <WrappedStoryDeck
        open={storyDeckOpen}
        onClose={() => setStoryDeckOpen(false)}
        data={data}
        siteName={siteName}
        memberPlural={memberPlural}
      />
    </div>
  );
}
