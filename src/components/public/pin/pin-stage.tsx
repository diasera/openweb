"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useGraphics } from "@/components/3d/graphics-provider";
import { useAppMotion, useArrowKeys, useSnapTrack } from "@/components/motion";
import { LazyMediaLightbox } from "@/components/ui/lazy-media-lightbox";
import { mixPhotoLight, PhotoLight } from "@/components/ui/photo-light";
import { pauseHiddenVideos, SlideArrow } from "@/components/ui/slide-media";
import { useHydrated } from "@/lib/hooks/use-now";
import { slideAspectRatio, stageRatios } from "@/lib/media/display";
import { mediaDownloadHref } from "@/lib/media/download";
import { clearPinEntry, leavePinEntry, readPinEntry } from "@/lib/media/pin-entry";
import type { PinNeighbor, PinNeighbors } from "@/lib/media/pin-order";
import type { MediaSlide } from "@/lib/media/slides";
import { setViewedMedia } from "@/lib/media/viewed-media";
import { cn } from "@/lib/utils/cn";
import { photoSize } from "./pin-photo";
import { pinHref, PinRail } from "./pin-rail";
import { neighborItem, StageSlide, type StageItem } from "./stage-slide";
import styles from "./pin.module.css";

/** Sedekat ini rel dianggap sampai; sisanya tinggal ekor animasi snap. */
const ARRIVED = 0.015;
/** Foto yang dibuka didahulukan sebelum Pin berikutnya mulai disiapkan. */
const PREPARE_NEXT_MS = 900;
const PREPARE_NEXT_WHILE_SWIPING_MS = 150;

/**
 * Panggung halaman Pin: foto selebar layar yang digeser ke samping, melewati
 * foto terakhir langsung masuk Pin berikutnya. Pin tetangga hanya satu foto
 * intip; begitu sampai, alamatnya dibuka sungguhan dengan mengganti riwayat,
 * jadi tautan, musik, dan komentar selalu milik Pin yang terlihat.
 */
export function PinStage({
  pinId,
  title,
  slides,
  neighbors,
  videoMuted,
  children,
}: {
  pinId: string;
  /** Judul lengkap untuk teks alternatif foto. */
  title: string;
  slides: readonly MediaSlide[];
  neighbors: PinNeighbors;
  /** Pin bermusik: videonya mulai tanpa suara. */
  videoMuted: boolean;
  /** Isi lembar detail. */
  children: ReactNode;
}) {
  const router = useRouter();
  const { navigate } = useAppMotion();
  const { lite } = useGraphics();
  const hydrated = useHydrated();
  // Dibaca sekali: sesudah ini halaman tidak bergantung pada asalnya.
  const [entry] = useState(() => readPinEntry(pinId));
  const [nextReady, setNextReady] = useState(Boolean(entry));
  const [skipFrom, setSkipFrom] = useState<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [theater, setTheater] = useState<{ quiet: boolean } | null>(null);
  const roomRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLElement>(null);
  const leavingRef = useRef(false);
  const turnRef = useRef(0);

  const count = slides.length;
  const ratios = slides.map(slideAspectRatio);
  const stages = stageRatios(ratios);
  const own: StageItem[] = slides.map((slide, index) => ({
    slide,
    ratio: ratios[index]!,
    stage: stages[index]!,
  }));
  // Render server selalu mulai dari foto pertama, jadi tetangga kiri menyusul.
  const previous = hydrated ? neighborItem(neighbors.previous) : null;
  const next = neighborItem(neighbors.next);
  // Kartu Berikutnya dari foto ke-1: foto ke-2 dst. dilewati, bukan diputar cepat.
  const reachable = skipFrom === null ? own : own.slice(0, skipFrom + 1);
  const items = [previous, ...reachable, next].filter((item) => item !== null);
  const first = previous ? -1 : 0;
  const lastOwn = reachable.length - 1;

  function leaveTo(pin: PinNeighbor, at: "first" | "last") {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    leavePinEntry({ pin, at, stageHeight: stageRef.current?.offsetHeight });
    navigate(pinHref(pin), { replace: true, transition: "swipe" });
  }

  /** Cahaya, kartu Pin berikutnya, dan pudarnya detail mengikuti jari tanpa render ulang. */
  function follow(raw: number) {
    const room = roomRef.current;
    if (!room) return;
    const position = Math.min(first + items.length - 1, Math.max(first, raw));
    const from = Math.floor(position + 0.0005);
    const mix = position - from;
    const over = mix > 0.001 ? items[from + 1 - first] : undefined;
    mixPhotoLight(room, items[from - first]!.slide.id, over?.slide.id ?? null, mix);

    const turn = position < 0 ? -position : Math.max(0, position - lastOwn);
    if (turn !== turnRef.current) {
      turnRef.current = turn;
      for (const part of room.querySelectorAll<HTMLElement>("[data-turning]")) {
        part.style.setProperty("--pin-turn", turn.toFixed(4));
      }
      if (turn > 0) room.dataset.turn = position < 0 ? "previous" : "next";
      else delete room.dataset.turn;
    }

    const nearest = Math.round(position);
    const pin = items[nearest - first]!.neighbor;
    if (pin && Math.abs(position - nearest) < ARRIVED) {
      leaveTo(pin, nearest < 0 ? "last" : "first");
    } else if (!pin && leavingRef.current) {
      // Digeser balik sebelum halaman tujuannya siap.
      leavingRef.current = false;
      setLeaving(false);
    }
  }

  const { trackRef, active, goTo, trackProps } = useSnapTrack({
    total: items.length,
    first,
    initial: entry?.at === "last" ? count - 1 : 0,
    onPosition: follow,
    onIndexChange: (index) => {
      // Pin berikutnya selalu dibuka dari atas halaman.
      if (items[index - first]?.neighbor && window.scrollY > 0) {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    onIdle: (position) => {
      // Batal pindah lewat kartu Berikutnya: kembalikan foto yang tadi dilewati.
      if (skipFrom !== null && Math.abs(position - skipFrom) < ARRIVED) setSkipFrom(null);
    },
  });

  const current = items[active - first] ?? own[0]!;
  const viewed = current.neighbor ? (active < 0 ? 0 : lastOwn) : active;
  const { type, url } = slides[viewed]!;

  const goToNextPin = useCallback(() => {
    if (viewed < count - 1) setSkipFrom(viewed);
    else goTo(count);
  }, [count, goTo, viewed]);

  useEffect(() => {
    if (skipFrom !== null) goTo(skipFrom + 1);
  }, [goTo, skipFrom]);

  const step = (direction: 1 | -1) => goTo(viewed + direction);
  useArrowKeys(step);

  // Tinggi panggung bergerak dari pin sebelumnya, tidak meloncat.
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage || !entry?.stageHeight) return;
    stage.style.height = `${entry.stageHeight}px`;
    void stage.offsetHeight;
    stage.style.height = "";
  }, [entry]);

  useEffect(() => clearPinEntry(), []);

  const nextId = neighbors.next?.id;
  useEffect(() => {
    if (!nextId || lite) return;
    const timer = window.setTimeout(
      () => {
        setNextReady(true);
        // `full`: bawaannya hanya menyiapkan kerangka rute, bukan isi pin ini.
        router.prefetch(pinHref({ id: nextId }), { kind: "full" });
      },
      entry ? PREPARE_NEXT_WHILE_SWIPING_MS : PREPARE_NEXT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [entry, lite, nextId, router]);

  useEffect(() => pauseHiddenVideos(trackRef.current, active), [active, trackRef]);

  const fileName = `pin-${pinId.slice(0, 8)}-${viewed + 1}`;
  useEffect(() => {
    const downloadHref = mediaDownloadHref(url, fileName);
    setViewedMedia(downloadHref ? { type, downloadHref } : null);
    return () => setViewedMedia(null);
  }, [fileName, type, url]);

  function openTheater(event: MouseEvent) {
    // Jari: tinggal fotonya. Tetikus dan papan ketik langsung melihat tombolnya.
    const { pointerType } = event.nativeEvent as globalThis.PointerEvent;
    setTheater({ quiet: pointerType === "touch" });
  }

  const layers = items.map((item, order) => ({
    slide: item.slide,
    near: Math.abs(order + first - active) <= 1 || (nextReady && item === next),
    style: photoSize(item),
  }));
  const light = (
    <PhotoLight layers={layers} shown={current.slide.id} layerClassName={styles.sized} />
  );

  return (
    <div className={styles.page}>
      <div
        ref={roomRef}
        data-rail={count > 1 || next ? undefined : "none"}
        className={cn(styles.room, styles.sized)}
        style={photoSize(current)}
      >
        <div className={styles.backdrop}>{light}</div>

        <div className={styles.layout}>
          <div className={styles.media}>
            <section
              ref={stageRef}
              aria-label={`Foto: ${title}`}
              aria-roledescription={count > 1 ? "carousel" : undefined}
              className={cn(styles.stage, "group/slides")}
            >
              <div ref={trackRef} {...trackProps} className={cn("snap-track flex", styles.track)}>
                {items.map((item, order) => {
                  const index = order + first;
                  return (
                    <StageSlide
                      key={item.slide.id}
                      item={item}
                      index={index}
                      count={count}
                      title={title}
                      morphName={`pin-${pinId}`}
                      active={index === active}
                      last={index === lastOwn}
                      // Foto pin sebelumnya sudah ada di cache bila datang dari sana.
                      near={
                        item.neighbor
                          ? nextReady && (index > 0 || Boolean(entry))
                          : Math.abs(index - active) <= 1
                      }
                      preload={index === 0 && !entry}
                      instant={item.slide.id === entry?.pin.preview.id}
                      waiting={leaving && index === active}
                      videoMuted={videoMuted}
                      onOpen={openTheater}
                    />
                  );
                })}
              </div>

              {(viewed > 0 || neighbors.previous) && (
                <SlideArrow
                  direction="previous"
                  label={
                    viewed > 0 ? "Foto sebelumnya" : `Pin sebelumnya: ${neighbors.previous?.label}`
                  }
                  onClick={() => step(-1)}
                  className={styles.arrow}
                />
              )}
              {(viewed < count - 1 || neighbors.next) && (
                <SlideArrow
                  direction="next"
                  label={
                    viewed < count - 1 ? "Foto berikutnya" : `Pin berikutnya: ${neighbors.next?.label}`
                  }
                  onClick={() => step(1)}
                  className={styles.arrow}
                />
              )}
              {count > 1 && (
                <span className="sr-only" aria-live="polite">
                  Foto {viewed + 1} dari {count}
                </span>
              )}
            </section>

            {(count > 1 || next) && (
              <PinRail
                slides={slides}
                active={viewed}
                neighbors={neighbors}
                onSelect={goTo}
                onNext={goToNextPin}
              />
            )}
          </div>

          <div className={styles.sheet}>
            <div className={styles.sheetLight}>{light}</div>
            <div className={styles.content}>{children}</div>
          </div>
        </div>
      </div>

      <LazyMediaLightbox
        open={theater !== null}
        onClose={() => setTheater(null)}
        slides={slides}
        label={title}
        initialIndex={viewed}
        onIndexChange={(index) => goTo(index, false)}
        quiet={theater?.quiet}
      />
    </div>
  );
}
