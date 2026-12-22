"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import {
  AnimatePresence,
  animate,
  useMotionValue,
  useTransform,
} from "motion/react";
import * as m from "motion/react-m";
import {
  SPRING_SHEET,
  SPRING_SNAPPY,
  TWEEN_FAST,
  projectMomentum,
} from "@/components/motion";
import type { MediaSlide } from "@/lib/media/slides";
import { gradientCss } from "@/lib/utils/color";
import { cn } from "@/lib/utils/cn";
import { LightboxFooter, LightboxHeader } from "./media-lightbox-toolbar";
import { ResilientImage } from "./slide-media";

const MIN_SCALE = 1;
const MAX_SCALE = 4;
const DOUBLE_TAP_SCALE = 2.4;
const DOUBLE_TAP_MS = 300;
const TAP_SLOP_PX = 10;
const DISMISS_DISTANCE_PX = 105;
const DISMISS_PROJECTED_PX = 140;
const SWIPE_SLIDE_PX = 56;
const SLIDESHOW_MS = 4500;

const SUPABASE_HOST = (() => {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "";
  if (!raw) return null;
  try {
    return new URL(raw).hostname;
  } catch {
    return null;
  }
})();

function shouldBypassNextImageOptimizer(url: string, forceUnoptimized: boolean): boolean {
  if (forceUnoptimized) return true;
  if (url.startsWith("/")) return false;
  if (url.startsWith("blob:") || url.startsWith("data:")) return true;
  try {
    const parsed = new URL(url);
    return !(
      SUPABASE_HOST &&
      parsed.hostname === SUPABASE_HOST &&
      parsed.pathname.startsWith("/storage/v1/object/public/") &&
      parsed.search === ""
    );
  } catch {
    return true;
  }
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

interface Point {
  x: number;
  y: number;
}

interface SingleGesture {
  pointerId: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  lastTime: number;
  velocityX: number;
  velocityY: number;
  baseTx: number;
  baseTy: number;
  mode: "undecided" | "pan" | "dismiss" | "swipe";
}

interface PinchGesture {
  startDist: number;
  startScale: number;
  startMidX: number;
  startMidY: number;
  baseTx: number;
  baseTy: number;
}

export interface MediaLightboxProps {
  open: boolean;
  onClose: () => void;
  slides: readonly MediaSlide[];
  label: string;
  initialIndex?: number;
  onIndexChange?: (index: number) => void;
  unoptimized?: boolean;
  /** Dibuka dengan ketukan jari: tinggal fotonya, tombol muncul saat diketuk lagi. */
  quiet?: boolean;
}

/**
 * Pusat Theater Lightbox layar penuh berbasis native `<dialog>` top-layer +
 * Motion v15 `useMotionValue` 120Hz (pinch-to-zoom, pan, swipe horizontal
 * real-time, drag-to-dismiss dengan momentum, non-passive wheel zoom,
 * thumbnail strip, dan mode Auto-Play Slideshow). Di layar sentuh satu ketukan
 * menampilkan atau menyembunyikan semua tombolnya.
 */
export function MediaLightbox({
  open,
  onClose,
  slides,
  label,
  initialIndex = 0,
  onIndexChange,
  unoptimized = false,
  quiet = false,
}: MediaLightboxProps) {
  return (
    <AnimatePresence>
      {open && slides.length > 0 && (
        <LightboxViewport
          key="lightbox-viewport"
          onClose={onClose}
          slides={slides}
          label={label}
          initialIndex={initialIndex}
          onIndexChange={onIndexChange}
          unoptimized={unoptimized}
          quiet={quiet}
        />
      )}
    </AnimatePresence>
  );
}

function LightboxViewport({
  onClose,
  slides,
  label,
  initialIndex,
  onIndexChange,
  unoptimized,
  quiet,
}: Required<Pick<MediaLightboxProps, "onClose" | "slides" | "label" | "unoptimized" | "quiet">> & {
  initialIndex: number;
  onIndexChange?: (index: number) => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pointersRef = useRef<Map<number, Point>>(new Map());
  const singleRef = useRef<SingleGesture | null>(null);
  const pinchRef = useRef<PinchGesture | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number }>({
    time: 0,
    x: 0,
    y: 0,
  });
  const lastDoubleTriggerRef = useRef(0);
  const tapTimerRef = useRef(0);

  const total = slides.length;
  const multiple = total > 1;
  const [index, setIndex] = useState(() => clamp(initialIndex, 0, total - 1));
  const safeIndex = clamp(index, 0, total - 1);
  const currentSlide = slides[safeIndex]!;
  const isPhoto = currentSlide.type === "photo" && Boolean(currentSlide.url);

  // MotionValues 120Hz: nol re-render React saat pan, pinch, swipe, atau dismiss.
  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const zoomScale = useMotionValue(1);
  const wrapX = useMotionValue(0);
  const wrapY = useMotionValue(0);
  const wrapScale = useTransform(wrapY, [0, 900], [1, 0.86]);
  const backdropOpacity = useTransform(wrapY, [0, 340], [1, 0.2]);

  // Hanya persentase zoom (dibulatkan 1%) disimpan di state untuk toolbar & kursor.
  const [zoomPercent, setZoomPercent] = useState(100);
  const [playing, setPlaying] = useState(false);
  const [slideProgress, setSlideProgress] = useState(0);
  const [controlsHidden, setControlsHidden] = useState(quiet);

  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    return () => {
      window.clearTimeout(tapTimerRef.current);
      if (dialog.open) dialog.close();
    };
  }, []);

  const syncZoomPercent = useCallback((scale: number) => {
    const rounded = Math.round(scale * 100);
    setZoomPercent((prev) => (prev === rounded ? prev : rounded));
  }, []);

  const clampPan = useCallback((tx: number, ty: number, scale: number) => {
    if (scale <= 1.01) return { tx: 0, ty: 0 };
    const stage = stageRef.current;
    const maxX = ((stage?.clientWidth ?? window.innerWidth) * (scale - 1)) / 2;
    const maxY = ((stage?.clientHeight ?? window.innerHeight) * (scale - 1)) / 2;
    return {
      tx: clamp(tx, -maxX, maxX),
      ty: clamp(ty, -maxY, maxY),
    };
  }, []);

  const applyScale = useCallback(
    (
      nextScale: number,
      anchorClientX?: number,
      anchorClientY?: number,
      immediate = false,
    ) => {
      if (!isPhoto) return;
      const clampedScale = clamp(Math.round(nextScale * 100) / 100, MIN_SCALE, MAX_SCALE);
      if (clampedScale > 1.02) setPlaying(false);

      if (clampedScale <= 1.01) {
        if (immediate) {
          zoomScale.set(1);
          panX.set(0);
          panY.set(0);
        } else {
          void animate(zoomScale, 1, SPRING_SNAPPY);
          void animate(panX, 0, SPRING_SNAPPY);
          void animate(panY, 0, SPRING_SNAPPY);
        }
        syncZoomPercent(1);
        return;
      }

      const curScale = zoomScale.get();
      const curTx = panX.get();
      const curTy = panY.get();
      let nextTx = curTx;
      let nextTy = curTy;
      const stage = stageRef.current;
      const ratio = clampedScale / curScale;
      if (stage && anchorClientX !== undefined && anchorClientY !== undefined) {
        const rect = stage.getBoundingClientRect();
        const offsetX = anchorClientX - (rect.left + rect.width / 2);
        const offsetY = anchorClientY - (rect.top + rect.height / 2);
        nextTx = offsetX - (offsetX - curTx) * ratio;
        nextTy = offsetY - (offsetY - curTy) * ratio;
      } else {
        nextTx = curTx * ratio;
        nextTy = curTy * ratio;
      }

      const panned = clampPan(nextTx, nextTy, clampedScale);
      if (immediate) {
        zoomScale.set(clampedScale);
        panX.set(panned.tx);
        panY.set(panned.ty);
      } else {
        void animate(zoomScale, clampedScale, SPRING_SNAPPY);
        void animate(panX, panned.tx, SPRING_SNAPPY);
        void animate(panY, panned.ty, SPRING_SNAPPY);
      }
      syncZoomPercent(clampedScale);
    },
    [clampPan, isPhoto, panX, panY, syncZoomPercent, zoomScale],
  );

  const selectSlide = useCallback(
    (target: number) => {
      const next = clamp(target, 0, total - 1);
      if (next === safeIndex) return;
      setIndex(next);
      zoomScale.set(1);
      panX.set(0);
      panY.set(0);
      wrapX.set(0);
      wrapY.set(0);
      syncZoomPercent(1);
      setSlideProgress(0);
      onIndexChange?.(next);
    },
    [onIndexChange, panX, panY, safeIndex, syncZoomPercent, total, wrapX, wrapY, zoomScale],
  );

  // Auto-play slideshow untuk slide foto; jeda otomatis pada video atau saat di-zoom.
  useEffect(() => {
    if (!playing || !multiple || !isPhoto || zoomPercent > 102) return;
    const start = performance.now();
    const timer = window.setInterval(() => {
      const elapsed = performance.now() - start;
      const ratio = Math.min(1, elapsed / SLIDESHOW_MS);
      setSlideProgress(ratio);
      if (elapsed >= SLIDESHOW_MS) {
        selectSlide(safeIndex < total - 1 ? safeIndex + 1 : 0);
      }
    }, 80);
    return () => window.clearInterval(timer);
  }, [isPhoto, multiple, playing, safeIndex, selectSlide, total, zoomPercent]);

  // Non-passive wheel listener: mencegah peringatan passive event & halaman ikut scroll.
  const handleWheelNative = useEffectEvent((event: WheelEvent) => {
    if (!isPhoto) return;
    event.preventDefault();
    const step =
      event.ctrlKey || event.metaKey ? -event.deltaY * 0.012 : -event.deltaY * 0.003;
    if (Math.abs(step) < 0.01) return;
    applyScale(zoomScale.get() + step, event.clientX, event.clientY, true);
  });

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const listener = (event: WheelEvent) => handleWheelNative(event);
    stage.addEventListener("wheel", listener, { passive: false });
    return () => stage.removeEventListener("wheel", listener);
  }, []);

  const onKeyShortcut = useEffectEvent((event: KeyboardEvent) => {
    if ((event.target as HTMLElement | null)?.closest("video")) return;
    if (event.key === "ArrowRight" && multiple) {
      event.preventDefault();
      setPlaying(false);
      selectSlide(safeIndex + 1);
    } else if (event.key === "ArrowLeft" && multiple) {
      event.preventDefault();
      setPlaying(false);
      selectSlide(safeIndex - 1);
    } else if (event.key === " " && multiple && isPhoto) {
      event.preventDefault();
      setPlaying((prev) => !prev);
    } else if ((event.key === "+" || event.key === "=") && isPhoto) {
      event.preventDefault();
      applyScale(zoomScale.get() + 0.5);
    } else if (event.key === "-" && isPhoto) {
      event.preventDefault();
      applyScale(zoomScale.get() - 0.5);
    } else if (event.key === "0" && isPhoto) {
      event.preventDefault();
      applyScale(1);
    }
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyShortcut);
    return () => window.removeEventListener("keydown", onKeyShortcut);
  }, []);

  function toggleDoubleZoom(clientX: number, clientY: number) {
    if (!isPhoto) return;
    const now = performance.now();
    if (now - lastDoubleTriggerRef.current < 380) return;
    lastDoubleTriggerRef.current = now;
    if (zoomScale.get() > 1.05) {
      applyScale(1);
    } else {
      applyScale(DOUBLE_TAP_SCALE, clientX, clientY);
    }
  }

  function startPinchFromPointers() {
    const pts = Array.from(pointersRef.current.values());
    if (pts.length < 2) return;
    const [a, b] = [pts[0]!, pts[1]!];
    const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
    pinchRef.current = {
      startDist: dist,
      startScale: zoomScale.get(),
      startMidX: (a.x + b.x) / 2,
      startMidY: (a.y + b.y) / 2,
      baseTx: panX.get(),
      baseTy: panY.get(),
    };
    singleRef.current = null;
    wrapX.set(0);
    wrapY.set(0);
    setPlaying(false);
  }

  function onStagePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (
      (event.pointerType === "mouse" && event.button !== 0) ||
      (event.target as HTMLElement).closest("button, a, video")
    ) {
      return;
    }

    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size === 2 && isPhoto) {
      startPinchFromPointers();
      return;
    }

    if (pointersRef.current.size === 1) {
      const zoomed = zoomScale.get() > 1.01;
      singleRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastY: event.clientY,
        lastTime: performance.now(),
        velocityX: 0,
        velocityY: 0,
        baseTx: panX.get(),
        baseTy: panY.get(),
        mode: zoomed ? "pan" : "undecided",
      };
    }
  }

  function onStagePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, {
      x: event.clientX,
      y: event.clientY,
    });

    if (pointersRef.current.size >= 2 && pinchRef.current && isPhoto) {
      const pts = Array.from(pointersRef.current.values());
      const [a, b] = [pts[0]!, pts[1]!];
      const dist = Math.max(12, Math.hypot(b.x - a.x, b.y - a.y));
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      const nextScale = clamp(
        pinchRef.current.startScale * (dist / pinchRef.current.startDist),
        MIN_SCALE,
        MAX_SCALE,
      );
      const panned = clampPan(
        pinchRef.current.baseTx + (midX - pinchRef.current.startMidX),
        pinchRef.current.baseTy + (midY - pinchRef.current.startMidY),
        nextScale,
      );
      zoomScale.set(nextScale);
      panX.set(panned.tx);
      panY.set(panned.ty);
      syncZoomPercent(nextScale);
      return;
    }

    const session = singleRef.current;
    if (!session || session.pointerId !== event.pointerId) return;

    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;
    const now = performance.now();
    const dt = Math.max(1, now - session.lastTime);
    session.velocityX = ((event.clientX - session.lastX) / dt) * 1000;
    session.velocityY = ((event.clientY - session.lastY) / dt) * 1000;
    session.lastX = event.clientX;
    session.lastY = event.clientY;
    session.lastTime = now;

    if (session.mode === "pan") {
      const panned = clampPan(
        session.baseTx + dx,
        session.baseTy + dy,
        zoomScale.get(),
      );
      panX.set(panned.tx);
      panY.set(panned.ty);
      return;
    }

    if (session.mode === "undecided") {
      if (Math.hypot(dx, dy) < 8) return;
      if (multiple && Math.abs(dx) > Math.abs(dy) * 1.15) {
        session.mode = "swipe";
        setPlaying(false);
      } else if (dy > 0 && Math.abs(dy) >= Math.abs(dx)) {
        session.mode = "dismiss";
        setPlaying(false);
      } else {
        return;
      }
    }

    if (session.mode === "swipe") {
      // Hambatan karet saat di ujung slide pertama/terakhir.
      const atEdge = (dx > 0 && safeIndex === 0) || (dx < 0 && safeIndex === total - 1);
      wrapX.set(atEdge ? dx * 0.28 : dx);
      return;
    }

    if (session.mode === "dismiss") {
      wrapX.set(dx * 0.25);
      wrapY.set(Math.max(0, dy));
    }
  }

  function onStagePointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    pointersRef.current.delete(event.pointerId);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    if (pinchRef.current) {
      if (pointersRef.current.size < 2) {
        pinchRef.current = null;
        if (zoomScale.get() <= 1.03) {
          applyScale(1);
        }
      }
      return;
    }

    const session = singleRef.current;
    if (!session || session.pointerId !== event.pointerId) return;
    singleRef.current = null;

    const dx = event.clientX - session.startX;
    const dy = event.clientY - session.startY;

    if (session.mode === "dismiss") {
      const projected = projectMomentum(dy, session.velocityY, 0.18);
      if (dy > DISMISS_DISTANCE_PX || (dy > 32 && projected > DISMISS_PROJECTED_PX)) {
        onClose();
      } else {
        void animate(wrapX, 0, SPRING_SHEET);
        void animate(wrapY, 0, SPRING_SHEET);
      }
      return;
    }

    if (session.mode === "swipe" && multiple) {
      const projectedX = projectMomentum(dx, session.velocityX, 0.14);
      if ((dx < -SWIPE_SLIDE_PX || projectedX < -95) && safeIndex < total - 1) {
        selectSlide(safeIndex + 1);
      } else if ((dx > SWIPE_SLIDE_PX || projectedX > 95) && safeIndex > 0) {
        selectSlide(safeIndex - 1);
      } else {
        void animate(wrapX, 0, SPRING_SNAPPY);
      }
      return;
    }

    if (
      event.pointerType !== "mouse" &&
      Math.hypot(dx, dy) <= TAP_SLOP_PX &&
      isPhoto
    ) {
      const now = performance.now();
      const last = lastTapRef.current;
      if (
        now - last.time < DOUBLE_TAP_MS &&
        Math.hypot(event.clientX - last.x, event.clientY - last.y) < 40
      ) {
        lastTapRef.current = { time: 0, x: 0, y: 0 };
        window.clearTimeout(tapTimerRef.current);
        toggleDoubleZoom(event.clientX, event.clientY);
        return;
      }
      lastTapRef.current = { time: now, x: event.clientX, y: event.clientY };
      // Ditunda selama ketukan kedua (perbesar) masih mungkin datang.
      tapTimerRef.current = window.setTimeout(
        () => setControlsHidden((hidden) => !hidden),
        DOUBLE_TAP_MS,
      );
    }
  }

  const bypassForUrl = useCallback(
    (url: string) => shouldBypassNextImageOptimizer(url, unoptimized),
    [unoptimized],
  );
  const bypassOptimizer = bypassForUrl(currentSlide.url);
  const slideAlt = multiple
    ? `${label} — ${safeIndex + 1} dari ${total}`
    : label;

  return (
    <dialog
      ref={dialogRef}
      aria-label={`Tampilan penuh: ${label}`}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      className="animate-fade-in fixed inset-0 m-0 hidden h-dvh max-h-none w-full max-w-none flex-col overflow-hidden bg-transparent p-0 text-white backdrop:bg-transparent open:flex"
    >
      {/* Latar teater gelap + proyeksi cahaya warna ambient dari foto aktif */}
      <m.div
        exit={{ opacity: 0 }}
        transition={TWEEN_FAST}
        style={{ opacity: backdropOpacity }}
        onClick={onClose}
        aria-hidden="true"
        className="absolute inset-0 bg-[#050507]"
      >
        {isPhoto && (
          <Image
            key={currentSlide.id}
            src={currentSlide.url}
            alt=""
            fill
            sizes="120px"
            quality={30}
            unoptimized={bypassOptimizer}
            draggable={false}
            className="pointer-events-none scale-125 select-none object-cover opacity-35 blur-3xl saturate-175 transition-opacity duration-500 contrast-more:hidden"
          />
        )}
      </m.div>

      <LightboxHeader
        label={label}
        safeIndex={safeIndex}
        total={total}
        multiple={multiple}
        playing={playing}
        slideProgress={slideProgress}
        hidden={controlsHidden && isPhoto}
        onTogglePlay={() => setPlaying((prev) => !prev)}
        onClose={onClose}
      />

      {/* Panggung utama: zoom, pan, dan usap real-time 120Hz (tanpa initial opacity WAAPI di dalam <dialog>) */}
      <m.div
        ref={stageRef}
        exit={{ opacity: 0, scale: 0.94 }}
        transition={SPRING_SHEET}
        onPointerDown={onStagePointerDown}
        onPointerMove={onStagePointerMove}
        onPointerUp={onStagePointerEnd}
        onPointerCancel={onStagePointerEnd}
        onDoubleClick={(event) => {
          if (!(event.target as HTMLElement).closest("button, a, video")) {
            toggleDoubleZoom(event.clientX, event.clientY);
          }
        }}
        onClick={(event) => {
          if (event.target === event.currentTarget && zoomPercent <= 101) {
            onClose();
          }
        }}
        className={cn(
          "relative z-10 flex min-h-0 flex-1 touch-none select-none items-center justify-center overflow-hidden px-2 sm:px-14",
          isPhoto && (zoomPercent > 101 ? "cursor-grab active:cursor-grabbing" : "cursor-zoom-in"),
        )}
      >
        <m.div
          style={{ x: wrapX, y: wrapY, scale: wrapScale }}
          className="relative flex h-full w-full max-w-6xl items-center justify-center"
        >
          <m.div
            style={{ x: panX, y: panY, scale: zoomScale }}
            className="relative h-full w-full"
          >
            {!currentSlide.url ? (
              <div
                className="h-full w-full rounded-2xl"
                style={{ background: gradientCss(currentSlide.id) }}
              />
            ) : currentSlide.type === "video" ? (
              <video
                key={currentSlide.id}
                controls
                autoPlay
                playsInline
                aria-label={slideAlt}
                className="h-full w-full object-contain"
              >
                <source
                  src={currentSlide.url}
                  type={currentSlide.mime_type ?? undefined}
                />
                Browser ini belum dapat memutar codec video tersebut.
              </video>
            ) : (
              <ResilientImage
                key={currentSlide.id}
                src={currentSlide.url}
                alt={slideAlt}
                fill
                sizes="100vw"
                quality={90}
                preload
                unoptimized={bypassOptimizer}
                draggable={false}
                className="pointer-events-none select-none object-contain"
              />
            )}
          </m.div>
        </m.div>

        {multiple && (
          <>
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => {
                setPlaying(false);
                selectSlide(safeIndex - 1);
              }}
              aria-label="Media sebelumnya"
              className="motion-pressable media-badge absolute left-3 top-1/2 z-20 hidden -translate-y-1/2 place-items-center rounded-full p-2.5 text-white hover:bg-white/18 disabled:pointer-events-none disabled:opacity-25 sm:grid"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safeIndex === total - 1}
              onClick={() => {
                setPlaying(false);
                selectSlide(safeIndex + 1);
              }}
              aria-label="Media berikutnya"
              className="motion-pressable media-badge absolute right-3 top-1/2 z-20 hidden -translate-y-1/2 place-items-center rounded-full p-2.5 text-white hover:bg-white/18 disabled:pointer-events-none disabled:opacity-25 sm:grid"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </>
        )}
      </m.div>

      <LightboxFooter
        slides={slides}
        safeIndex={safeIndex}
        total={total}
        multiple={multiple}
        isPhoto={isPhoto}
        zoomPercent={zoomPercent}
        hidden={controlsHidden && isPhoto}
        canZoomOut={zoomPercent > MIN_SCALE * 100 + 1}
        canZoomIn={zoomPercent < MAX_SCALE * 100 - 1}
        bypassForUrl={bypassForUrl}
        onSelectSlide={(next) => {
          setPlaying(false);
          selectSlide(next);
        }}
        onZoomStep={(delta) => applyScale(zoomScale.get() + delta)}
        onResetZoom={() => applyScale(1)}
      />
    </dialog>
  );
}
