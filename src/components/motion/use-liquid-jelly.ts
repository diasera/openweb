"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from "react";
import { useMotionValue, useSpring } from "motion/react";
import { SPRING_LIQUID_JELLY, rubberBandSigned } from "./springs";

export interface LiquidPinchOptions {
  /** Pergeseran elastis maksimum sumbu X (px). */
  maxShiftX?: number;
  /** Pergeseran elastis maksimum sumbu Y (px). */
  maxShiftY?: number;
  /** Tambahan regang skala maksimum sumbu X (mis. 0.14 => scaleX maks 1.14). */
  maxStretchX?: number;
  /** Tambahan regang skala maksimum sumbu Y (mis. 0.22 => scaleY maks 1.22). */
  maxStretchY?: number;
  /**
   * Faktor konservasi luas/volume kaca (0..1).
   * Pada nilai bawaan 0.84, tarikan vertikal yang memanjangkan `scaleY` otomatis
   * mencubit pinggang `scaleX` sehingga `scaleX * scaleY ≈ 1` (khas gel iOS 26).
   */
  volumeFactor?: number;
}

export interface LiquidPinchResult {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
  originX: "0%" | "50%" | "100%";
  originY: "0%" | "50%" | "100%";
  intensity: number;
}

/**
 * Matematika fisika jeli penjaga volume (*volume-preserving jelly pinch*):
 * menarik kaca ke atas/bawah memanjangkan tinggi sambil mencubit lebar secara
 * proporsional (`scaleX * scaleY ≈ 1`), dan menarik ke samping bekerja simetris.
 * Fungsi murni agar dipakai seragam oleh `useLiquidJelly` maupun `useLiquidScrub`
 * serta mudah diuji deterministik.
 */
export function computeVolumePreservingPinch(
  dx: number,
  dy: number,
  {
    maxShiftX = 14,
    maxShiftY = 18,
    maxStretchX = 0.12,
    maxStretchY = 0.2,
    volumeFactor = 0.84,
  }: LiquidPinchOptions = {},
): LiquidPinchResult {
  const x = maxShiftX > 0 ? rubberBandSigned(dx, maxShiftX) : 0;
  const y = maxShiftY > 0 ? rubberBandSigned(dy, maxShiftY) : 0;

  const px = maxShiftX > 0 ? Math.min(1, Math.abs(x) / maxShiftX) : 0;
  const py = maxShiftY > 0 ? Math.min(1, Math.abs(y) / maxShiftY) : 0;

  const stretchX = px * maxStretchX;
  const stretchY = py * maxStretchY;
  // Sedikit mengembang pada tarikan diagonal murni agar orb terasa berisi.
  const diagonalSwell = 1 + 0.03 * Math.min(px, py);

  const scaleX = Number(
    ((diagonalSwell * (1 + stretchX)) / Math.pow(1 + stretchY, volumeFactor)).toFixed(4),
  );
  const scaleY = Number(
    ((diagonalSwell * (1 + stretchY)) / Math.pow(1 + stretchX, volumeFactor)).toFixed(4),
  );

  const originX: "0%" | "50%" | "100%" = dx < -3 ? "100%" : dx > 3 ? "0%" : "50%";
  const originY: "0%" | "50%" | "100%" = dy < -3 ? "100%" : dy > 3 ? "0%" : "50%";
  const intensity = Number(Math.min(1, Math.hypot(px, py)).toFixed(4));

  return { x, y, scaleX, scaleY, originX, originY, intensity };
}

function isTypingElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

export interface UseLiquidJellyOptions extends LiquidPinchOptions {
  /** Sumbu tarikan yang diizinkan: bebas segala arah ("both"), vertikal ("y"), atau horizontal ("x"). */
  axis?: "both" | "x" | "y";
  allowUp?: boolean;
  allowDown?: boolean;
  allowLeft?: boolean;
  allowRight?: boolean;
  disabled?: boolean;
  activationThresholdPx?: number;
  /** Ambang jarak tarikan (px) untuk memicu aksi saat dilepas (mis. buka/tutup Dynamic Island / swipe dismiss). */
  commitThresholdUpPx?: number;
  commitThresholdDownPx?: number;
  commitThresholdLeftPx?: number;
  commitThresholdRightPx?: number;
  onCommitPull?: (direction: "up" | "down" | "left" | "right") => void;
  /** Abaikan gestur jika dimulai dari elemen input/editor. */
  ignoreTypingTargets?: boolean;
  /** Abaikan gestur jika dimulai di dalam elemen yang cocok dengan selector ini. */
  ignoreSelector?: string;
  /** Izinkan wadah scroll vertikal di dalam target tetap menggulir sebelum memicu pull sumbu Y. */
  respectInnerScroll?: boolean;
  /** Lama penekanan klik setelah tarikan selesai agar tidak memicu navigasi tak sengaja. */
  suppressClickMs?: number;
}

/**
 * Hook fisika jeli Liquid Glass bersama (Pola Sarang Laba-Laba):
 * - Dipakai oleh Dynamic Island (tarik-bawah / usap-atas berbentuk tetesan air mata)
 *   dan Orb `+` terpisah di Tab Bar (cubitan kenyal segala arah).
 * - Menerima `targetRef` dari pemanggil (ramah React Compiler) dan menggunakan
 *   listener `window` saat gestur aktif agar tidak pernah kehilangan pointer.
 */
export function useLiquidJelly<T extends HTMLElement = HTMLElement>(
  targetRef: RefObject<T | null>,
  {
    axis = "both",
    allowUp = true,
    allowDown = true,
    allowLeft = true,
    allowRight = true,
    disabled = false,
    activationThresholdPx = 7,
    maxShiftX = 14,
    maxShiftY = 18,
    maxStretchX = 0.14,
    maxStretchY = 0.18,
    volumeFactor = 0.84,
    commitThresholdUpPx,
    commitThresholdDownPx,
    commitThresholdLeftPx,
    commitThresholdRightPx,
    onCommitPull,
    ignoreTypingTargets = false,
    ignoreSelector = "[data-liquid-slider]",
    respectInnerScroll = false,
    suppressClickMs = 220,
  }: UseLiquidJellyOptions = {},
) {
  const [pinching, setPinching] = useState(false);
  const [transformOrigin, setTransformOrigin] = useState("50% 50%");

  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const rawScaleX = useMotionValue(1);
  const rawScaleY = useMotionValue(1);

  const x = useSpring(rawX, SPRING_LIQUID_JELLY);
  const y = useSpring(rawY, SPRING_LIQUID_JELLY);
  const scaleX = useSpring(rawScaleX, SPRING_LIQUID_JELLY);
  const scaleY = useSpring(rawScaleY, SPRING_LIQUID_JELLY);

  const suppressClickRef = useRef(false);
  const suppressTimerRef = useRef<number | null>(null);
  const cleanupRef = useRef<(() => void) | null>(null);
  const commitRef = useRef(onCommitPull);

  useEffect(() => {
    commitRef.current = onCommitPull;
  }, [onCommitPull]);

  useEffect(() => {
    return () => {
      cleanupRef.current?.();
      if (suppressTimerRef.current !== null) {
        window.clearTimeout(suppressTimerRef.current);
      }
    };
  }, []);

  const isClickSuppressed = useCallback(() => suppressClickRef.current, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<T>) => {
      if (disabled || event.button > 0) return;
      if (ignoreTypingTargets && isTypingElement(event.target)) return;
      if (
        ignoreSelector &&
        event.target instanceof Element &&
        event.target.closest(ignoreSelector)
      ) {
        return;
      }
      if (!targetRef.current) return;

      // Temukan wadah scroll vertikal terdalam antara target sentuhan & kontainer
      let innerScroller: HTMLElement | null = null;
      if (respectInnerScroll && event.target instanceof HTMLElement) {
        let node: HTMLElement | null = event.target;
        while (node && node !== targetRef.current) {
          const oy = getComputedStyle(node).overflowY;
          if ((oy === "auto" || oy === "scroll") && node.scrollHeight > node.clientHeight + 2) {
            innerScroller = node;
            break;
          }
          node = node.parentElement;
        }
      }

      cleanupRef.current?.();

      const pointerId = event.pointerId;
      const startX = event.clientX;
      const startY = event.clientY;
      let activated = false;
      let lastDx = 0;
      let lastDy = 0;

      const resetPhysics = () => {
        rawX.set(0);
        rawY.set(0);
        rawScaleX.set(1);
        rawScaleY.set(1);
      };

      const finish = (commit: boolean) => {
        cleanup();
        resetPhysics();
        if (!activated) return;

        setPinching(false);
        suppressClickRef.current = true;
        if (suppressTimerRef.current !== null) {
          window.clearTimeout(suppressTimerRef.current);
        }
        suppressTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressTimerRef.current = null;
        }, suppressClickMs);

        if (!commit) return;
        const horizontalDominant = Math.abs(lastDx) > Math.abs(lastDy);
        if (horizontalDominant) {
          if (
            commitThresholdRightPx !== undefined &&
            allowRight &&
            lastDx >= commitThresholdRightPx
          ) {
            commitRef.current?.("right");
            return;
          }
          if (
            commitThresholdLeftPx !== undefined &&
            allowLeft &&
            lastDx <= -commitThresholdLeftPx
          ) {
            commitRef.current?.("left");
            return;
          }
        }
        if (
          commitThresholdDownPx !== undefined &&
          allowDown &&
          lastDy >= commitThresholdDownPx
        ) {
          commitRef.current?.("down");
        } else if (
          commitThresholdUpPx !== undefined &&
          allowUp &&
          lastDy <= -commitThresholdUpPx
        ) {
          commitRef.current?.("up");
        } else if (
          commitThresholdRightPx !== undefined &&
          allowRight &&
          lastDx >= commitThresholdRightPx
        ) {
          commitRef.current?.("right");
        } else if (
          commitThresholdLeftPx !== undefined &&
          allowLeft &&
          lastDx <= -commitThresholdLeftPx
        ) {
          commitRef.current?.("left");
        }
      };

      const onMove = (moveEvent: PointerEvent) => {
        if (moveEvent.pointerId !== pointerId) return;
        const rawDx = moveEvent.clientX - startX;
        const rawDy = moveEvent.clientY - startY;

        if (!activated) {
          if (axis === "y") {
            if (Math.abs(rawDx) > 14 && Math.abs(rawDx) > Math.abs(rawDy)) {
              finish(false);
              return;
            }
            if (innerScroller) {
              const atTop = innerScroller.scrollTop <= 1;
              const atBottom =
                innerScroller.scrollTop + innerScroller.clientHeight >=
                innerScroller.scrollHeight - 2;
              if ((rawDy < 0 && !atBottom) || (rawDy > 0 && !atTop)) {
                finish(false);
                return;
              }
            }
            const validDir =
              (allowDown && rawDy >= activationThresholdPx) ||
              (allowUp && rawDy <= -activationThresholdPx);
            if (!validDir) return;
          } else if (axis === "x") {
            if (Math.abs(rawDy) > 14 && Math.abs(rawDy) > Math.abs(rawDx)) {
              finish(false);
              return;
            }
            const validDir =
              (allowRight && rawDx >= activationThresholdPx) ||
              (allowLeft && rawDx <= -activationThresholdPx);
            if (!validDir) return;
          } else {
            if (Math.hypot(rawDx, rawDy) < activationThresholdPx) return;
          }
          activated = true;
          setPinching(true);
        }

        lastDx = rawDx;
        lastDy = rawDy;
        if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

        const dx =
          axis === "y"
            ? 0
            : (rawDx < 0 && !allowLeft) || (rawDx > 0 && !allowRight)
              ? rawDx * 0.18
              : rawDx;
        const dy =
          axis === "x"
            ? 0
            : (rawDy < 0 && !allowUp) || (rawDy > 0 && !allowDown)
              ? rawDy * 0.18
              : rawDy;

        const pinch = computeVolumePreservingPinch(dx, dy, {
          maxShiftX: axis === "y" ? 0 : maxShiftX,
          maxShiftY: axis === "x" ? 0 : maxShiftY,
          maxStretchX: axis === "y" ? 0 : maxStretchX,
          maxStretchY: axis === "x" ? 0 : maxStretchY,
          volumeFactor,
        });

        rawX.set(pinch.x);
        rawY.set(pinch.y);
        rawScaleX.set(pinch.scaleX);
        rawScaleY.set(pinch.scaleY);

        const nextOrigin = `${pinch.originX} ${pinch.originY}`;
        setTransformOrigin((prev) => (prev === nextOrigin ? prev : nextOrigin));
      };

      const onUp = (upEvent: PointerEvent) => {
        if (upEvent.pointerId !== pointerId) return;
        finish(true);
      };

      const onCancel = (cancelEvent: PointerEvent) => {
        if (cancelEvent.pointerId !== pointerId) return;
        finish(false);
      };

      const cleanup = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onCancel);
        cleanupRef.current = null;
      };

      cleanupRef.current = cleanup;
      window.addEventListener("pointermove", onMove, { passive: true });
      window.addEventListener("pointerup", onUp, { passive: true });
      window.addEventListener("pointercancel", onCancel, { passive: true });
    },
    [
      activationThresholdPx,
      allowDown,
      allowLeft,
      allowRight,
      allowUp,
      axis,
      commitThresholdDownPx,
      commitThresholdLeftPx,
      commitThresholdRightPx,
      commitThresholdUpPx,
      disabled,
      ignoreSelector,
      ignoreTypingTargets,
      maxShiftX,
      maxShiftY,
      maxStretchX,
      maxStretchY,
      rawScaleX,
      rawScaleY,
      rawX,
      rawY,
      respectInnerScroll,
      suppressClickMs,
      targetRef,
      volumeFactor,
    ],
  );

  const onClickCapture = useCallback((event: ReactMouseEvent<T>) => {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return {
    pinching,
    transformOrigin,
    isClickSuppressed,
    motionValues: { x, y, scaleX, scaleY },
    handlers: {
      onPointerDown,
      onClickCapture,
    },
  };
}
