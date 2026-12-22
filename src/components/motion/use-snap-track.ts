"use client";

import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { projectMomentum } from "./springs";

/** Bagian lebar yang harus ditempuh seretan tetikus sebelum pindah item. */
const DRAG_COMMIT_RATIO = 0.22;
const DRAG_SLOP_PX = 6;
const DRAG_MOMENTUM = 0.16;
/** Cadangan untuk peramban tanpa event `scrollend`. */
const SETTLE_FALLBACK_MS = 480;
/** Rel dianggap diam bila selama ini tidak ada event gulir. */
const IDLE_MS = 140;

interface MouseDrag {
  pointerId: number;
  startX: number;
  startLeft: number;
  startIndex: number;
  lastX: number;
  lastTime: number;
  velocity: number;
  moved: boolean;
}

/** Lebar satu item. `clientWidth` dibulatkan peramban, jadi item ke-10 meleset beberapa piksel. */
function itemWidth(track: HTMLElement, total: number): number {
  return total > 0 ? track.scrollWidth / total : 0;
}

/** Item tujuan setelah tetikus dilepas: satu seretan paling jauh satu item. */
export function resolveDragTarget(
  startIndex: number,
  distancePx: number,
  velocityPxPerSec: number,
  widthPx: number,
): number {
  if (widthPx <= 0) return startIndex;
  const projected = projectMomentum(distancePx, velocityPxPerSec, DRAG_MOMENTUM) / widthPx;
  if (Math.abs(projected) < DRAG_COMMIT_RATIO) return startIndex;
  return startIndex + (projected < 0 ? 1 : -1);
}

/**
 * Rel geser satu layar satu item (Pola Sarang Laba-Laba). Usapan jari memakai
 * scroll-snap bawaan peramban sehingga momentumnya mengikuti perangkat; hook
 * ini hanya melacak item aktif serta menambah papan ketik dan seretan tetikus.
 * Dipakai MediaCarousel dan panggung halaman Pin.
 */
export function useSnapTrack({
  total,
  first = 0,
  initial = 0,
  onIndexChange,
  onPosition,
  onIdle,
}: {
  /** Jumlah seluruh item di rel, termasuk tetangga. */
  total: number;
  /** Nomor item paling kiri; negatif bila ada tetangga di depan item 0. */
  first?: number;
  /** Item yang terlihat saat pertama dipasang. */
  initial?: number;
  onIndexChange?: (index: number) => void;
  /** Posisi gulir pecahan (mis. 1.4) tiap bingkai, untuk efek tanpa render ulang. */
  onPosition?: (position: number) => void;
  /** Posisi saat rel berhenti bergerak (jari boleh masih menempel). */
  onIdle?: (position: number) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef(0);
  const idleRef = useRef(0);
  const settleRef = useRef(0);
  const activeRef = useRef(initial);
  const mountedRef = useRef(false);
  const dragRef = useRef<MouseDrag | null>(null);
  const suppressClickRef = useRef(false);
  // Target gulir terprogram: posisi antara tidak dilaporkan ke induk.
  const pendingRef = useRef<number | null>(null);
  const [active, setActive] = useState(initial);
  const last = first + total - 1;

  const goTo = useCallback(
    (target: number, smooth = true) => {
      const track = trackRef.current;
      if (!track || total === 0) return;
      const next = Math.min(last, Math.max(first, target));
      pendingRef.current = next;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      track.scrollTo({
        left: (next - first) * itemWidth(track, total),
        behavior: smooth && !reduced ? "smooth" : "auto",
      });
    },
    [first, last, total],
  );

  const sync = useCallback(() => {
    frameRef.current = 0;
    const track = trackRef.current;
    const width = track ? itemWidth(track, total) : 0;
    if (!track || width === 0) return;
    const position = track.scrollLeft / width + first;
    onPosition?.(position);
    const next = Math.min(last, Math.max(first, Math.round(position)));
    const pending = pendingRef.current;
    if (pending !== null && next === pending) pendingRef.current = null;
    if (next === activeRef.current) return;
    activeRef.current = next;
    setActive(next);
    if (pending === null || next === pending) onIndexChange?.(next);
  }, [first, last, onIndexChange, onPosition, total]);

  useEffect(
    () => () => {
      cancelAnimationFrame(frameRef.current);
      window.clearTimeout(idleRef.current);
      window.clearTimeout(settleRef.current);
    },
    [],
  );

  const placeActive = useEffectEvent(() => {
    const track = trackRef.current;
    if (!track) return;
    if (!mountedRef.current && first === 0 && initial === 0) {
      // Foto yang sempat digeser sebelum hidrasi menjadi item aktif, bukan ditimpa.
      sync();
    } else {
      track.scrollLeft = (activeRef.current - first) * itemWidth(track, total);
    }
    mountedRef.current = true;
  });

  // Item aktif tetap di tempat saat tetangga kiri baru dipasang setelah hidrasi.
  useLayoutEffect(() => {
    placeActive();
  }, [first]);

  // Induk mengurangi jumlah item (mis. foto dihapus di Buat Pin).
  useEffect(() => {
    if (total > 0 && activeRef.current > last) goTo(last, false);
  }, [goTo, last, total]);

  function onScroll() {
    if (!frameRef.current) frameRef.current = requestAnimationFrame(sync);
    if (!onIdle) return;
    window.clearTimeout(idleRef.current);
    idleRef.current = window.setTimeout(() => {
      const track = trackRef.current;
      const width = track ? itemWidth(track, total) : 0;
      if (track && width > 0) onIdle(track.scrollLeft / width + first);
    }, IDLE_MS);
  }

  function onKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const keys: Record<string, number> = {
      ArrowRight: active + 1,
      ArrowLeft: active - 1,
      Home: 0,
      End: last,
    };
    if (!(event.key in keys) || (event.target as HTMLElement).closest("video")) return;
    event.preventDefault();
    goTo(keys[event.key]);
  }

  /** Snap dimatikan selama diseret, lalu dinyalakan lagi setelah rel berhenti. */
  function releaseSnap(track: HTMLDivElement) {
    const restore = () => {
      window.clearTimeout(settleRef.current);
      track.removeEventListener("scrollend", restore);
      delete track.dataset.dragging;
    };
    track.addEventListener("scrollend", restore);
    settleRef.current = window.setTimeout(restore, SETTLE_FALLBACK_MS);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    // Sentuhan pengguna membatalkan target gulir terprogram.
    pendingRef.current = null;
    suppressClickRef.current = false;
    const track = trackRef.current;
    if (!track || total < 2 || event.pointerType !== "mouse" || event.button !== 0) return;
    if ((event.target as HTMLElement).closest("video, a, input")) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startLeft: track.scrollLeft,
      startIndex: activeRef.current,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
      moved: false,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved) {
      if (Math.abs(distance) < DRAG_SLOP_PX) return;
      drag.moved = true;
      suppressClickRef.current = true;
      window.clearTimeout(settleRef.current);
      track.setPointerCapture(event.pointerId);
      track.dataset.dragging = "true";
    }
    const elapsed = Math.max(1, event.timeStamp - drag.lastTime);
    drag.velocity = ((event.clientX - drag.lastX) / elapsed) * 1000;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    track.scrollLeft = drag.startLeft - distance;
  }

  function onPointerEnd(event: ReactPointerEvent<HTMLDivElement>) {
    const drag = dragRef.current;
    const track = trackRef.current;
    if (!drag || !track || drag.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (!drag.moved) return;
    releaseSnap(track);
    goTo(
      resolveDragTarget(
        drag.startIndex,
        event.clientX - drag.startX,
        event.type === "pointercancel" ? 0 : drag.velocity,
        itemWidth(track, total),
      ),
    );
  }

  /** Lepas seretan bukan ketukan: jangan membuka foto atau tautan di bawahnya. */
  function onClickCapture(event: ReactMouseEvent<HTMLDivElement>) {
    if (!suppressClickRef.current) return;
    suppressClickRef.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    trackRef,
    active,
    goTo,
    onKeyDown,
    trackProps: {
      onScroll,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onClickCapture,
    },
  };
}
