"use client";

import { useEffect, type RefObject } from "react";
import { isDepthTargetHydrated } from "./use-depth-pointer";
import { computeVolumePreservingPinch } from "./use-liquid-jelly";

/**
 * Target universal Liquid Glass pinch & drag (Pola Sarang Laba-Laba):
 * satu mesin fisika terpusat di MotionProvider memberi sensasi geser/cubit
 * penjaga volume (`scaleX * scaleY ≈ 1`) + pantulan pegas optik modern kepada
 * seluruh tombol kaca, pil, ubin statistik, lencana tanggal, dan kartu ringkas.
 */
const JELLY_TARGET_SELECTOR = [
  "[data-liquid-jelly]",
  ".glass-button",
  ".glass-pill-subtle",
  ".glass",
  ".glass-well",
  "button.motion-pressable",
  "a.motion-pressable",
  ".motion-card",
].join(", ");

/** Elemen yang sudah memiliki mesin gestur sendiri atau tidak boleh digeser. */
const JELLY_EXCLUDE_SELECTOR = [
  "[data-liquid-scrub]",
  "[data-scrubbing]",
  ".floating-tabbar",
  "[data-tab-fab]",
  'nav[aria-label="Navigasi desktop"]',
  "[data-liquid-slider]",
  '[role="switch"]',
  "[data-liquid-switch]",
  "[data-no-liquid-jelly]",
  "[data-site-hero]",
  "[data-month-bar]",
  "[data-liquid-chart]",
  "input",
  "textarea",
  "select",
  '[contenteditable="true"]',
  '[aria-disabled="true"]',
  ":disabled",
].join(", ");

const ACTIVATION_PX = 4;
const SUPPRESS_CLICK_PX = 16;
const SETTLE_MS = 480;

export interface GlobalJellyBounds {
  width: number;
  height: number;
  isExplicit: boolean;
}

/**
 * Menentukan profil fisika elastis berdasarkan ukuran elemen.
 * Mengembalikan `null` untuk kontainer raksasa (mis. kartu artikel panjang)
 * agar seleksi teks dan scroll panjang tidak pernah terganggu.
 */
export function resolveGlobalJellyProfile({
  width,
  height,
  isExplicit,
}: GlobalJellyBounds) {
  if (width < 16 || height < 16) return null;
  if (!isExplicit && (height > 340 || (width > 520 && height > 120))) {
    return null;
  }
  const compact = height <= 96 && width <= 320;
  if (compact) {
    return {
      compact: true,
      maxShiftX: 11,
      maxShiftY: 11,
      maxStretchX: 0.14,
      maxStretchY: 0.14,
      volumeFactor: 0.86,
    };
  }
  return {
    compact: false,
    maxShiftX: 7,
    maxShiftY: 7,
    maxStretchX: 0.045,
    maxStretchY: 0.045,
    volumeFactor: 0.84,
  };
}

/**
 * Listener pointer global tanpa re-render React untuk cubit & geser elastis
 * pada seluruh tombol, chip, dan ubin Liquid Glass di seluruh website.
 */
export function useGlobalLiquidJelly(
  hydratedRootsRef: RefObject<WeakSet<HTMLElement>>,
) {
  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

    let activeEl: HTMLElement | null = null;
    let activePointerId = -1;
    let startX = 0;
    let startY = 0;
    let isTouch = false;
    let activated = false;
    let maxTravel = 0;
    let profile: ReturnType<typeof resolveGlobalJellyProfile> = null;
    let rect: DOMRect | null = null;
    let rafId = 0;
    let latestDx = 0;
    let latestDy = 0;
    let latestClientX = 0;
    let latestClientY = 0;
    let suppressedTarget: HTMLElement | null = null;
    let suppressTimer = 0;
    const settleTimers = new WeakMap<HTMLElement, number>();

    const clearSettleTimer = (el: HTMLElement) => {
      const existing = settleTimers.get(el);
      if (existing !== undefined) {
        window.clearTimeout(existing);
        settleTimers.delete(el);
      }
    };

    const clearInlineJelly = (el: HTMLElement) => {
      clearSettleTimer(el);
      el.removeAttribute("data-jelly-active");
      el.removeAttribute("data-jelly-settling");
      el.removeAttribute("data-pinching");
      el.style.removeProperty("transform");
      el.style.removeProperty("transform-origin");
    };

    const paintFrame = () => {
      rafId = 0;
      if (!activeEl || !profile || !activated) return;
      const pinch = computeVolumePreservingPinch(latestDx, latestDy, profile);
      activeEl.style.transformOrigin = `${pinch.originX} ${pinch.originY}`;
      activeEl.style.transform = `translate3d(${pinch.x.toFixed(2)}px, ${pinch.y.toFixed(2)}px, 0) scale3d(${pinch.scaleX}, ${pinch.scaleY}, 1)`;

      if (rect && rect.width > 0 && rect.height > 0) {
        const nx = Math.max(0, Math.min(1, (latestClientX - rect.left) / rect.width));
        const ny = Math.max(0, Math.min(1, (latestClientY - rect.top) / rect.height));
        activeEl.style.setProperty("--lg-x", `${(nx * 100).toFixed(1)}%`);
        activeEl.style.setProperty("--lg-y", `${(ny * 100).toFixed(1)}%`);
        activeEl.setAttribute("data-liquid-lit", "");
      }
    };

    const releaseActive = (springBack: boolean) => {
      cancelAnimationFrame(rafId);
      rafId = 0;

      const el = activeEl;
      const wasActivated = activated;
      const travel = maxTravel;
      activeEl = null;
      activePointerId = -1;
      activated = false;
      maxTravel = 0;
      profile = null;
      rect = null;

      if (!el) return;

      if (!wasActivated || !springBack) {
        clearInlineJelly(el);
        return;
      }

      if (travel >= SUPPRESS_CLICK_PX) {
        suppressedTarget = el;
        window.clearTimeout(suppressTimer);
        suppressTimer = window.setTimeout(() => {
          suppressedTarget = null;
          suppressTimer = 0;
        }, 180);
      }

      el.removeAttribute("data-jelly-active");
      el.removeAttribute("data-pinching");
      el.setAttribute("data-jelly-settling", "");
      // Kembalikan ke identitas agar transisi pegas `--motion-spring-bouncy` memantul kenyal.
      el.style.transform = "translate3d(0px, 0px, 0px) scale3d(1, 1, 1)";
      clearSettleTimer(el);
      const timer = window.setTimeout(() => {
        clearInlineJelly(el);
      }, SETTLE_MS);
      settleTimers.set(el, timer);
    };

    const onPointerDown = (event: PointerEvent) => {
      if (reducedMotion.matches || !event.isPrimary) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (!(event.target instanceof Element)) return;
      if (event.target.closest(JELLY_EXCLUDE_SELECTOR)) return;

      const candidate = event.target.closest<HTMLElement>(JELLY_TARGET_SELECTOR);
      if (!candidate) return;
      if (candidate.closest(JELLY_EXCLUDE_SELECTOR)) return;
      // Jangan mengambil alih pemicu tarik-bawah utama Kapsul Atas.
      if (candidate.matches('header[data-dynamic-island] button[aria-haspopup="dialog"]')) {
        return;
      }
      if (
        !isDepthTargetHydrated(
          candidate,
          hydratedRootsRef.current,
          document.readyState,
        )
      ) {
        return;
      }

      const bounds = candidate.getBoundingClientRect();
      const nextProfile = resolveGlobalJellyProfile({
        width: bounds.width,
        height: bounds.height,
        isExplicit: candidate.hasAttribute("data-liquid-jelly"),
      });
      if (!nextProfile) return;

      if (activeEl) releaseActive(false);
      clearSettleTimer(candidate);

      activeEl = candidate;
      activePointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      latestClientX = event.clientX;
      latestClientY = event.clientY;
      latestDx = 0;
      latestDy = 0;
      isTouch = event.pointerType === "touch";
      activated = false;
      maxTravel = 0;
      profile = nextProfile;
      rect = bounds;
    };

    const onPointerMove = (event: PointerEvent) => {
      if (!activeEl || !profile || event.pointerId !== activePointerId) return;
      const dx = event.clientX - startX;
      const dy = event.clientY - startY;
      const dist = Math.hypot(dx, dy);

      if (!activated) {
        if (dist < ACTIVATION_PX) return;
        // Di HP sentuh, kartu berukuran sedang tetap memprioritaskan gulir vertikal alami.
        if (isTouch && !profile.compact && Math.abs(dy) > Math.abs(dx) * 1.15) {
          releaseActive(false);
          return;
        }
        // Bila Kapsul Atas induk sedang ditarik vertikal, serahkan penuh ke Island.
        if (activeEl.closest('[data-dynamic-island][data-pinching="true"]')) {
          releaseActive(false);
          return;
        }
        activated = true;
        activeEl.removeAttribute("data-jelly-settling");
        activeEl.setAttribute("data-jelly-active", "");
        activeEl.setAttribute("data-pinching", "true");
      }

      maxTravel = Math.max(maxTravel, dist);
      latestDx = dx;
      latestDy = dy;
      latestClientX = event.clientX;
      latestClientY = event.clientY;

      if (!rafId) {
        rafId = requestAnimationFrame(paintFrame);
      }
    };

    const onPointerUp = (event: PointerEvent) => {
      if (event.pointerId !== activePointerId) return;
      releaseActive(true);
    };

    const onPointerCancel = (event: PointerEvent) => {
      if (event.pointerId !== activePointerId) return;
      releaseActive(true);
    };

    const onClickCapture = (event: MouseEvent) => {
      if (!suppressedTarget || !(event.target instanceof Node)) return;
      if (suppressedTarget.contains(event.target)) {
        event.preventDefault();
        event.stopPropagation();
        suppressedTarget = null;
        window.clearTimeout(suppressTimer);
        suppressTimer = 0;
      }
    };

    const onDragStart = (event: DragEvent) => {
      if (activeEl) event.preventDefault();
    };

    const onScroll = () => {
      if (isTouch && activeEl && !profile?.compact) {
        releaseActive(false);
      }
    };

    document.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.addEventListener("dragstart", onDragStart);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerup", onPointerUp, { passive: true });
    window.addEventListener("pointercancel", onPointerCancel, { passive: true });
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("click", onClickCapture, true);

    return () => {
      releaseActive(false);
      window.clearTimeout(suppressTimer);
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("dragstart", onDragStart);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
      window.removeEventListener("pointercancel", onPointerCancel);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("click", onClickCapture, true);
    };
  }, [hydratedRootsRef]);
}
