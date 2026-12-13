"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { useMotionValue, useSpring, useTransform } from "motion/react";
import {
  SPRING_LIQUID_JELLY,
  SPRING_LIQUID_LIFT,
  SPRING_LIQUID_TRAVEL,
  rubberBandSigned,
} from "./springs";
import { computeVolumePreservingPinch } from "./use-liquid-jelly";

export interface ScrubSlotRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

function prefersReducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function trackOrigin(container: HTMLElement) {
  const rect = container.getBoundingClientRect();
  return {
    x: rect.left + container.clientLeft - container.scrollLeft,
    y: rect.top + container.clientTop - container.scrollTop,
  };
}

/**
 * Menghitung koordinat `el` relatif terhadap padding-box `container` dengan
 * menelusuri rantai `offsetParent`. Kebal terhadap wrapper `position: relative`
 * perantara (seperti di EventCountdown atau TabBar) dan kebal terhadap transform
 * scale sementara pada ancestor.
 */
export function measureSlotRelativeToContainer(
  el: HTMLElement,
  container: HTMLElement,
  origin = trackOrigin(container),
): ScrubSlotRect {
  let x = 0;
  let y = 0;
  let node: HTMLElement | null = el;
  while (node && node !== container) {
    x += node.offsetLeft;
    y += node.offsetTop;
    const parent = node.offsetParent as HTMLElement | null;
    if (!parent) break;
    if (parent !== container) {
      x += parent.clientLeft;
      y += parent.clientTop;
    }
    node = parent;
  }
  const w = el.offsetWidth;
  const h = el.offsetHeight;
  // offset* membulatkan ukuran teks. Pertahankan pecahan piksel hanya jika
  // posisi visual masih sesuai tata letak sebelum efek regang atau cubit.
  const rect = el.getBoundingClientRect();
  const left = rect.left - origin.x;
  const top = rect.top - origin.y;
  if (
    Math.round(left) === x && Math.round(top) === y &&
    Math.round(rect.width) === w && Math.round(rect.height) === h
  ) {
    return { x: left, y: top, w: rect.width, h: rect.height };
  }
  return { x, y, w, h };
}

/**
 * Menentukan indeks slot terdekat terhadap pusat koordinat lokal X.
 * Fungsi murni agar mudah diuji deterministik dan dipakai bersama lintas komponen.
 */
export function resolveScrubTargetIndex(
  slots: readonly ScrubSlotRect[],
  localX: number,
): number {
  if (slots.length === 0) return -1;
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < slots.length; i += 1) {
    const slot = slots[i]!;
    const center = slot.x + slot.w * 0.5;
    const dist = Math.abs(localX - center);
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return best;
}

/**
 * Menghitung faktor regang tetesan cairan (*squash-and-stretch* + pop-out lens)
 * berdasarkan kecepatan geser horizontal (px/detik) dan status drag aktif
 * sesuai kalibrasi optik optik modern Presisi.
 */
export function computeLiquidStretch(
  velocityPxPerSec: number,
  dragging: boolean,
  popOutScale = 1.15,
): { scaleX: number; scaleY: number } {
  const speed = Math.min(1, Math.abs(velocityPxPerSec) / 1100);
  const swell = dragging ? popOutScale : 1;
  const stretch = speed * (dragging ? 0.2 : 0.08);
  const scaleX = Number((swell * (1 + stretch)).toFixed(4));
  const scaleY = Number((swell * (1 - stretch * 0.62)).toFixed(4));
  return { scaleX, scaleY };
}

type DragMode = "none" | "scrub" | "pinch";

/**
 * Mesin fisika tetesan Liquid Glass optik optik modern Presisi (Pola Sarang Laba-Laba):
 * - Geser jari HP (`touch`) maupun drag kursor laptop (`mouse`) pada Tab Bar,
 *   Desktop Top Bar, Segmented Control, dan sakelar kepadatan/tampilan.
 * - Tetesan mengembang melewati tepi kapsul (*pop-out magnifying droplet*) dengan
 * `loupeClipPath` 120Hz lintas-browser (Chrome, browser seluler, Firefox) tanpa re-render.
 * - Cubitan jeli penjaga volume (`scaleX * scaleY ≈ 1`) saat Tab Bar ditarik ke atas
 *   (`verticalPinch: true`) maupun saat over-drag melewati ujung kiri/kanan.
 * - Regangan perjalanan (*traveling stretch*) otomatis saat tap/klik melompati menu.
 *
 * Menerima `containerRef` dari pemanggil (ramah React Compiler).
 */
export function useLiquidScrub<T extends HTMLElement = HTMLElement>(
  containerRef: RefObject<T | null>,
  {
    activeIndex,
    itemSelector = "[data-scrub-index]",
    onCommit,
    disabled = false,
    measureKey,
    verticalPinch = false,
    horizontalOverdrag = true,
    popOutScale = 1.16,
  }: {
    activeIndex: number;
    itemSelector?: string;
    onCommit: (index: number) => void;
    disabled?: boolean;
    measureKey?: string | number | boolean;
    /** Izinkan cubitan elastis vertikal saat bar ditarik ke atas/bawah (cocok untuk fixed Tab Bar). */
    verticalPinch?: boolean;
    /** Izinkan kapsul ikut tertarik & mencubit halus saat geser melewati ujung kiri/kanan. */
    horizontalOverdrag?: boolean;
    /** Skala pop-out tetesan saat diangkat/digeser (mis. 1.24 untuk Tab Bar agar menonjol keluar). */
    popOutScale?: number;
  },
) {
  const [slotCount, setSlotCount] = useState(0);
  const [scrubMode, setScrubMode] = useState<"idle" | "direct" | "liquid">("idle");
  const dragging = scrubMode !== "idle";
  const [pinching, setPinching] = useState(false);
  const [traveling, setTraveling] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);
  const [containerOrigin, setContainerOrigin] = useState("50% 50%");

  const slotsRef = useRef<ScrubSlotRect[]>([]);
  const commitRef = useRef(onCommit);
  const activeIndexRef = useRef<number>(activeIndex);
  const prevActiveIndexRef = useRef<number>(activeIndex);

  useEffect(() => {
    commitRef.current = onCommit;
  }, [onCommit]);

  useLayoutEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  // MotionValues tetesan aktif
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawW = useMotionValue(0);
  const rawH = useMotionValue(0);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);

  // Dimensi wadah & status terangkat untuk kalkulasi clip-path 120Hz (bebas stuck inline style)
  const containerW = useMotionValue(0);
  const containerH = useMotionValue(0);
  const liftedMv = useMotionValue(0);

  // MotionValues cubitan jeli wadah (vertical pull-up + horizontal over-drag)
  const rawBarX = useMotionValue(0);
  const rawBarY = useMotionValue(0);
  const rawBarScaleX = useMotionValue(1);
  const rawBarScaleY = useMotionValue(1);

  const x = useSpring(rawX, SPRING_LIQUID_TRAVEL);
  const y = useSpring(rawY, SPRING_LIQUID_TRAVEL);
  const width = useSpring(rawW, SPRING_LIQUID_TRAVEL);
  const height = useSpring(rawH, SPRING_LIQUID_TRAVEL);
  const scaleX = useSpring(rawScaleX, SPRING_LIQUID_LIFT);
  const scaleY = useSpring(rawScaleY, SPRING_LIQUID_LIFT);

  const barX = useSpring(rawBarX, SPRING_LIQUID_JELLY);
  const barY = useSpring(rawBarY, SPRING_LIQUID_JELLY);
  const barScaleX = useSpring(rawBarScaleX, SPRING_LIQUID_JELLY);
  const barScaleY = useSpring(rawBarScaleY, SPRING_LIQUID_JELLY);

  /**
   * Clip-path lensa pembesar mengikuti posisi dan ukuran pil selama gestur.
   * Memperhitungkan ekspansi `scaleX`/`scaleY` dari pusat tetesan sehingga isi di balik
   * tetesan tetap membesar presisi bahkan saat tetesan meluber keluar batas atas/bawah kapsul.
   */
  const loupeClipPath = useTransform(
    [x, y, width, height, scaleX, scaleY, containerW, containerH],
    (values: number[]) => {
      const [px, py, pw, ph, sx, sy, cw, ch] = values;
      if (!cw || !ch || !pw || !ph) return "inset(100% 100% 100% 100% round 9999px)";
      const visualW = pw * sx;
      const visualH = ph * sy;
      const left = px + (pw - visualW) * 0.5;
      const top = py + (ph - visualH) * 0.5;
      const right = cw - (left + visualW);
      const bottom = ch - (top + visualH);
      return `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px round 9999px)`;
    },
  );

  /**
   * Clip-path potongan balik (`polygon(evenodd, ...)`) untuk lapisan dasar 1.0× saat
   * tetesan sedang terangkat: melubangi tepat area di bawah tetesan kaca bening sehingga
   * tetesan tetap 100% transparan bening tanpa efek teks ganda (*double vision*).
   * Mengembalikan `"none"` secara deterministik saat `liftedMv === 0` agar inline style
   * `clip-path` tidak pernah tertinggal ketika tetesan kembali istirahat.
   */
  const baseCutoutClipPath = useTransform(
    [x, y, width, height, scaleX, scaleY, containerW, containerH, liftedMv],
    (values: number[]) => {
      const [px, py, pw, ph, sx, sy, cw, ch, isLifted] = values;
      if (isLifted < 0.5 || !cw || !ch || !pw || !ph) return "none";
      const visualW = pw * sx;
      const visualH = ph * sy;
      const left = Math.max(0, px + (pw - visualW) * 0.5);
      const top = Math.max(0, py + (ph - visualH) * 0.5);
      const right = Math.min(cw, px + (pw + visualW) * 0.5);
      const bottom = Math.min(ch, py + (ph + visualH) * 0.5);
      if (right <= left + 2 || bottom <= top + 2) return "none";
      const r = Math.min((right - left) * 0.5, (bottom - top) * 0.5);
      const cy = (top + bottom) * 0.5;
      const lCx = left + r;
      const rCx = right - r;
      const diag = r * 0.7071;
      const pts = [
        `${lCx.toFixed(1)}px ${top.toFixed(1)}px`,
        `${rCx.toFixed(1)}px ${top.toFixed(1)}px`,
        `${(rCx + diag).toFixed(1)}px ${(cy - diag).toFixed(1)}px`,
        `${right.toFixed(1)}px ${cy.toFixed(1)}px`,
        `${(rCx + diag).toFixed(1)}px ${(cy + diag).toFixed(1)}px`,
        `${rCx.toFixed(1)}px ${bottom.toFixed(1)}px`,
        `${lCx.toFixed(1)}px ${bottom.toFixed(1)}px`,
        `${(lCx - diag).toFixed(1)}px ${(cy + diag).toFixed(1)}px`,
        `${left.toFixed(1)}px ${cy.toFixed(1)}px`,
        `${(lCx - diag).toFixed(1)}px ${(cy - diag).toFixed(1)}px`,
        `${lCx.toFixed(1)}px ${top.toFixed(1)}px`,
      ];
      return `polygon(evenodd, -20% -20%, 120% -20%, 120% 120%, -20% 120%, -20% -20%, ${pts.join(", ")})`;
    },
  );

  const initializedRef = useRef(false);
  const dragStateRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    lastLocalX: number;
    lastTime: number;
    mode: DragMode;
    targetIndex: number;
    rectLeft: number;
    containerW: number;
    reduced: boolean;
    scroll: {
      parent: HTMLElement;
      bounds: DOMRect;
      start: number;
      max: number;
    } | null;
  } | null>(null);
  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const syncToSlot = useCallback(
    (slot: ScrubSlotRect | undefined, immediate = false) => {
      if (!slot) return;
      if (immediate || prefersReducedMotion()) {
        rawX.jump(slot.x);
        rawY.jump(slot.y);
        rawW.jump(slot.w);
        rawH.jump(slot.h);
        x.jump(slot.x);
        y.jump(slot.y);
        width.jump(slot.w);
        height.jump(slot.h);
      } else {
        rawX.set(slot.x);
        rawY.set(slot.y);
        rawW.set(slot.w);
        rawH.set(slot.h);
      }
    },
    [height, rawH, rawW, rawX, rawY, width, x, y],
  );

  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let frame = 0;
    const measure = () => {
      const cw = container.offsetWidth;
      const ch = container.offsetHeight;
      if (cw === 0 || ch === 0) return;

      containerW.set(cw);
      containerH.set(ch);

      const elements = Array.from(
        container.querySelectorAll<HTMLElement>(itemSelector),
      );
      const origin = trackOrigin(container);
      const nextSlots: ScrubSlotRect[] = elements.map((el) =>
        measureSlotRelativeToContainer(el, container, origin),
      );
      const prevSlots = slotsRef.current;
      const changed =
        nextSlots.length !== prevSlots.length ||
        nextSlots.some(
          (s, idx) =>
            s.x !== prevSlots[idx]!.x ||
            s.y !== prevSlots[idx]!.y ||
            s.w !== prevSlots[idx]!.w ||
            s.h !== prevSlots[idx]!.h,
        );
      if (!changed) return;
      slotsRef.current = nextSlots;
      if (prevSlots.length !== nextSlots.length) setSlotCount(nextSlots.length);

      const currentActive = activeIndexRef.current;
      if (
        (!dragStateRef.current || dragStateRef.current.mode === "none") &&
        currentActive >= 0
      ) {
        const slot = nextSlots[currentActive];
        if (slot) {
          syncToSlot(slot, !initializedRef.current);
          initializedRef.current = true;
        }
      }
    };

    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    // Observasi pertama sudah membawa tata letak awal. Membaca offsetWidth
    // saat hidrasi memaksa peramban menghitung ulang halaman untuk tiap kontrol.
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(measure);
    if (observer) {
      observer.observe(container);
      container.querySelectorAll<HTMLElement>(itemSelector).forEach((el) => observer.observe(el));
    } else {
      schedule();
    }

    const onTransitionEnd = (event: TransitionEvent) => {
      if (event.propertyName === "transform" || event.propertyName === "scale") schedule();
    };
    container.addEventListener("transitionend", onTransitionEnd);
    window.addEventListener("resize", schedule);
    window.visualViewport?.addEventListener("resize", schedule);

    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
      container.removeEventListener("transitionend", onTransitionEnd);
      window.removeEventListener("resize", schedule);
      window.visualViewport?.removeEventListener("resize", schedule);
    };
  }, [containerH, containerRef, containerW, itemSelector, measureKey, syncToSlot]);

  // Sinkronisasi perpindahan tap/klik normal dengan regangan cairan (traveling stretch)
  useEffect(() => {
    const prevIdx = prevActiveIndexRef.current;
    prevActiveIndexRef.current = activeIndex;

    if (dragStateRef.current && dragStateRef.current.mode !== "none") return;
    const slot = slotsRef.current[activeIndex];
    if (!slot) return;

    const wasInitialized = initializedRef.current;
    syncToSlot(slot, !wasInitialized);
    initializedRef.current = true;

    if (!wasInitialized || prevIdx === activeIndex || prevIdx < 0 || activeIndex < 0) {
      return;
    }

    if (prefersReducedMotion()) return;

    const distance = Math.abs(activeIndex - prevIdx);
    const stretchX = Math.min(1.3, 1.13 + distance * 0.045);
    const liftY = Math.max(0.92, popOutScale * 0.88);
    rawScaleX.set(stretchX);
    rawScaleY.set(liftY);

    const startFrame = requestAnimationFrame(() => setTraveling(true));

    const settleScaleTimer = window.setTimeout(() => {
      if (!dragStateRef.current || dragStateRef.current.mode === "none") {
        rawScaleX.set(1);
        rawScaleY.set(1);
      }
    }, 135);

    const endTravelTimer = window.setTimeout(() => {
      setTraveling(false);
    }, 290);

    return () => {
      cancelAnimationFrame(startFrame);
      window.clearTimeout(settleScaleTimer);
      window.clearTimeout(endTravelTimer);
      setTraveling(false);
    };
  }, [activeIndex, popOutScale, rawScaleX, rawScaleY, syncToSlot]);

  const endDrag = useCallback(
    (commit: boolean) => {
      const state = dragStateRef.current;
      dragStateRef.current = null;

      rawScaleX.set(1);
      rawScaleY.set(1);
      rawBarX.set(0);
      rawBarY.set(0);
      rawBarScaleX.set(1);
      rawBarScaleY.set(1);

      if (!state) return;

      const mode = state.mode;
      setScrubMode("idle");
      setPinching(false);
      setPreviewIndex(null);

      if (mode === "none") return;

      suppressClickRef.current = true;
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
      suppressTimerRef.current = window.setTimeout(() => {
        suppressClickRef.current = false;
        suppressTimerRef.current = null;
      }, 160);

      if (mode === "pinch") {
        // Selesai cubit vertikal: kembalikan tetesan ke slot aktif tanpa pindah rute
        const currentSlot = slotsRef.current[activeIndex];
        if (currentSlot) syncToSlot(currentSlot, false);
        return;
      }

      const finalIdx =
        commit && state.targetIndex >= 0 ? state.targetIndex : activeIndex;
      const targetSlot = slotsRef.current[finalIdx];
      if (targetSlot) syncToSlot(targetSlot, false);

      if (commit && state.targetIndex >= 0 && state.targetIndex !== activeIndex) {
        commitRef.current(state.targetIndex);
      }
    },
    [
      activeIndex,
      rawBarScaleX,
      rawBarScaleY,
      rawBarX,
      rawBarY,
      rawScaleX,
      rawScaleY,
      syncToSlot,
    ],
  );

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || event.button > 0) return;
      if (slotsRef.current.length < 2) return;
      const container = containerRef.current;
      if (!container) return;

      const rect = container.getBoundingClientRect();
      const localX = event.clientX - rect.left;
      const initialIdx = resolveScrubTargetIndex(slotsRef.current, localX);
      const parent = container.closest<HTMLElement>("[data-scrub-scroll]") ?? container.parentElement;
      const max = parent ? parent.scrollWidth - parent.clientWidth : 0;
      const reduced = prefersReducedMotion();

      dragStateRef.current = {
        pointerId: event.pointerId,
        startClientX: event.clientX,
        startClientY: event.clientY,
        lastLocalX: localX,
        lastTime: performance.now(),
        mode: "none",
        targetIndex: initialIdx >= 0 ? initialIdx : activeIndex,
        rectLeft: rect.left,
        containerW: rect.width,
        reduced,
        scroll: parent && max > 2
          ? { parent, bounds: parent.getBoundingClientRect(), start: parent.scrollLeft, max }
          : null,
      };

      // Respons sentuh instan saat jari menempel: tetesan sedikit mekar di bawah ibu jari
      if (!reduced) {
        rawScaleX.set(1.06);
        rawScaleY.set(1.06);
      }
    },
    [activeIndex, containerRef, disabled, rawScaleX, rawScaleY],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<T>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;

      const dx = event.clientX - state.startClientX;
      const dy = event.clientY - state.startClientY;
      const { reduced } = state;

      if (state.mode === "none") {
        if (Math.abs(dy) >= 5 && Math.abs(dy) > Math.abs(dx) * 1.1) {
          if (!verticalPinch) {
            // Biarkan pengguna menggulir halaman vertikal secara alami
            dragStateRef.current = null;
            rawScaleX.set(1);
            rawScaleY.set(1);
            return;
          }
          state.mode = "pinch";
          setPinching(true);
          try {
            containerRef.current?.setPointerCapture(event.pointerId);
          } catch {
            // Abaikan jika browser tidak mendukung capture pada target ini
          }
        } else if (Math.abs(dx) >= 5) {
          state.mode = "scrub";
          setScrubMode(reduced ? "direct" : "liquid");
          try {
            containerRef.current?.setPointerCapture(event.pointerId);
          } catch {
            // Abaikan jika browser tidak mendukung capture pada target ini
          }
        } else {
          return;
        }
      }

      if (state.mode === "pinch") {
        if (reduced) return;
        // Tarik ke atas -> melar vertikal + cubit pinggang menyempit (scaleX < 1, scaleY > 1).
        // Tarik ke bawah -> bantalan lembut teredam.
        const pullingUp = dy < 0;
        const pinch = computeVolumePreservingPinch(dx * 0.28, dy, {
          maxShiftX: 8,
          maxShiftY: pullingUp ? 22 : 7,
          maxStretchX: 0.06,
          maxStretchY: pullingUp ? 0.24 : 0.07,
          volumeFactor: 0.84,
        });
        rawBarX.set(pinch.x);
        rawBarY.set(pinch.y);
        rawBarScaleX.set(pinch.scaleX);
        rawBarScaleY.set(pinch.scaleY);

        const nextOrigin = `${pinch.originX} ${pinch.originY}`;
        setContainerOrigin((prev) => (prev === nextOrigin ? prev : nextOrigin));

        // Tetesan aktif ikut mengembang ringan saat kapsul dicubit
        rawScaleX.set(1 + pinch.intensity * 0.06);
        rawScaleY.set(1 + pinch.intensity * 0.1);
        return;
      }

      // Mode scrub horizontal (dengan auto-scroll halus bila di dalam wadah overflow-x)
      let scrollDelta = 0;
      if (state.scroll) {
        const { parent, bounds, start, max } = state.scroll;
        const edgeZone = 44;
        const right = event.clientX - (bounds.right - edgeZone);
        const left = bounds.left + edgeZone - event.clientX;
        const current = parent.scrollLeft;
        let next = current;
        if (right > 0) {
          next = Math.min(max, current + Math.min(18, Math.max(4, right * 0.35)));
        } else if (left > 0) {
          next = Math.max(0, current - Math.min(18, Math.max(4, left * 0.35)));
        }
        if (next !== current) parent.scrollLeft = next;
        scrollDelta = next - start;
      }

      const now = performance.now();
      const dt = Math.max(0.008, (now - state.lastTime) / 1000);
      const localX = event.clientX - state.rectLeft + scrollDelta;
      const velocity = (localX - state.lastLocalX) / dt;
      state.lastLocalX = localX;
      state.lastTime = now;

      const currentSlots = slotsRef.current;
      const nextIdx = resolveScrubTargetIndex(currentSlots, localX);
      if (nextIdx >= 0 && nextIdx !== state.targetIndex) {
        state.targetIndex = nextIdx;
        setPreviewIndex(nextIdx);
      }

      const targetSlot =
        currentSlots[nextIdx >= 0 ? nextIdx : Math.max(0, activeIndex)] ??
        currentSlots[0];
      if (!targetSlot) return;
      if (reduced) {
        syncToSlot(targetSlot, true);
        return;
      }

      const minX = currentSlots[0]?.x ?? 0;
      const lastSlot = currentSlots[currentSlots.length - 1];
      const maxX = lastSlot
        ? lastSlot.x + lastSlot.w - targetSlot.w
        : Math.max(0, state.containerW - targetSlot.w);

      const rawTargetX = localX - targetSlot.w * 0.5;
      const overX =
        rawTargetX < minX
          ? rawTargetX - minX
          : rawTargetX > maxX
            ? rawTargetX - maxX
            : 0;
      const clampedBaseX = Math.max(minX, Math.min(maxX, rawTargetX));
      const elasticX = clampedBaseX + rubberBandSigned(overX, 6);

      rawX.set(elasticX);
      rawY.set(targetSlot.y);
      rawW.set(targetSlot.w);
      rawH.set(targetSlot.h);

      const stretch = computeLiquidStretch(velocity, true, popOutScale);
      // Saat membentur ujung kiri/kanan, tetesan sedikit memampat di dinding kaca
      const wallCompression = Math.min(1, Math.abs(overX) / 56);
      rawScaleX.set(Number((stretch.scaleX * (1 - wallCompression * 0.09)).toFixed(4)));
      rawScaleY.set(Number((stretch.scaleY * (1 + wallCompression * 0.07)).toFixed(4)));

      // Saat jari sudah aktif menggeser tetesan horizontal, izinkan cubitan
      // vertikal lembut di SEMUA track (termasuk Kategori, Segmented, FilterChips)
      // tanpa pernah mengganggu guliran vertikal halaman saat diam.
      const liftDy = verticalPinch
        ? dy < -6
          ? dy * 0.7
          : dy > 10
            ? dy * 0.25
            : 0
        : Math.abs(dy) > 6
          ? dy * 0.52
          : 0;
      if ((horizontalOverdrag && overX !== 0) || liftDy !== 0) {
        const barPinch = computeVolumePreservingPinch(
          horizontalOverdrag ? overX : 0,
          liftDy,
          {
            maxShiftX: 11,
            maxShiftY: verticalPinch ? 14 : 9,
            maxStretchX: 0.085,
            maxStretchY: verticalPinch ? 0.16 : 0.11,
            volumeFactor: 0.84,
          },
        );
        rawBarX.set(barPinch.x);
        rawBarY.set(barPinch.y);
        rawBarScaleX.set(barPinch.scaleX);
        rawBarScaleY.set(barPinch.scaleY);
        const nextOrigin = `${barPinch.originX} ${barPinch.originY}`;
        setContainerOrigin((prev) => (prev === nextOrigin ? prev : nextOrigin));
      } else {
        rawBarX.set(0);
        rawBarY.set(0);
        rawBarScaleX.set(1);
        rawBarScaleY.set(1);
      }
    },
    [
      activeIndex,
      containerRef,
      horizontalOverdrag,
      popOutScale,
      rawBarScaleX,
      rawBarScaleY,
      rawBarX,
      rawBarY,
      rawH,
      rawScaleX,
      rawScaleY,
      rawW,
      rawX,
      rawY,
      syncToSlot,
      verticalPinch,
    ],
  );

  const onPointerUp = useCallback(
    (event: ReactPointerEvent<T>) => {
      const state = dragStateRef.current;
      if (!state || state.pointerId !== event.pointerId) return;
      try {
        if (containerRef.current?.hasPointerCapture(event.pointerId)) {
          containerRef.current.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Aman diabaikan
      }
      endDrag(true);
    },
    [containerRef, endDrag],
  );

  const onPointerCancel = useCallback(() => {
    endDrag(false);
  }, [endDrag]);

  const onClickCapture = useCallback((event: ReactMouseEvent<T>) => {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  const ready = activeIndex >= 0 && activeIndex < slotCount;
  const lifted = ready && (scrubMode === "liquid" || traveling);

  useLayoutEffect(() => {
    liftedMv.set(lifted ? 1 : 0);
  }, [lifted, liftedMv]);

  return {
    ready,
    dragging,
    pinching,
    traveling,
    lifted,
    previewIndex: dragging && previewIndex !== null ? previewIndex : activeIndex,
    motionValues: { x, y, width, height, scaleX, scaleY },
    loupeClipPath,
    baseCutoutClipPath,
    containerMotion: { x: barX, y: barY, scaleX: barScaleX, scaleY: barScaleY },
    containerOrigin,
    handlers: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
      onClickCapture,
    },
  };
}
