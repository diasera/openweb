"use client";

import { useEffect, type RefObject } from "react";

/**
 * Elemen yang mengikuti kursor & sentuhan (Pola Sarang Laba-Laba):
 * - Tilt 3D (.motion-card, [data-depth-tilt], [data-spotlight]) di pointer halus
 * - Kilau Fresnel Liquid Glass (.glass-card, .glass-button, .floating-tabbar,
 *   .floating-action-button, .sheet-panel, [data-liquid-interactive]) di kursor
 *   laptop MAUPUN sentuhan jari HP (100% pasif, tidak pernah memblokir scroll).
 */
const DEPTH_TILT_SELECTOR = ".motion-card, .spatial-3d, [data-depth-tilt], [data-spotlight]";
const DESKTOP_LIGHT_SELECTOR =
  ".motion-card, .spatial-3d, [data-depth-tilt], [data-spotlight], .glass, .glass-card, .glass-button, .glass-pill-subtle, .floating-tabbar, .floating-action-button, .sheet-panel, [data-liquid-interactive]";
/** Pada layar sentuh (HP), hanya kontrol kaca kecil yang ikut menyala agar scroll
 *  pada foto Hero & daftar kartu besar tetap 0ms overhead. */
const TOUCH_LIGHT_SELECTOR =
  ".glass, .glass-button, .glass-pill-subtle, .floating-tabbar, .floating-action-button, [data-liquid-interactive]";

const clamp = (value: number) => Math.max(-1, Math.min(1, value));
const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

/**
 * Memastikan elemen DOM sudah selesai terhidrasi sebelum dimutasi secara
 * imperatif (`data-liquid-lit`, `data-depth-active`, `--lg-x/--lg-y`).
 * Mencegah React hydration mismatch ketika kursor sudah bergerak di atas
 * halaman (mis. Hero) sementara segmen `<MotionPage>` masih streaming/hydrating.
 */
export function isDepthTargetHydrated(
  el: Pick<Element, "closest">,
  hydratedRoots: WeakSet<HTMLElement>,
  readyState: DocumentReadyState,
): boolean {
  if (readyState === "loading") return false;
  const routeRoot = el.closest<HTMLElement>(".route-motion");
  if (routeRoot) return hydratedRoots.has(routeRoot);
  return true;
}

/**
 * Satu listener pointer global untuk seluruh aplikasi (0 re-render React,
 * di-throttle 1x per frame): menulis --depth-px/--depth-py (tilt 3D) dan
 * --lg-x/--lg-y + data-liquid-lit (kilau Fresnel reaktif kursor & sentuhan).
 */
export function useDepthPointer(
  hydratedRootsRef: RefObject<WeakSet<HTMLElement>>,
) {
  useEffect(() => {
    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let target: HTMLElement | null = null;
    let isTiltSurface = false;
    let rect: DOMRect | null = null;
    let frame = 0;
    let pointerX = 0;
    let pointerY = 0;
    let pointerIsTouch = false;

    const release = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      if (target) {
        target.style.removeProperty("--depth-px");
        target.style.removeProperty("--depth-py");
        target.style.removeProperty("--lg-x");
        target.style.removeProperty("--lg-y");
        target.removeAttribute("data-depth-active");
        target.removeAttribute("data-liquid-lit");
      }
      target = null;
      isTiltSurface = false;
      rect = null;
    };

    const apply = () => {
      frame = 0;
      if (!target) return;
      // Diukur saat masuk/scroll saja, bukan tiap frame, agar tidak memicu layout.
      rect ??= target.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;

      const nx = clamp01((pointerX - rect.left) / rect.width);
      const ny = clamp01((pointerY - rect.top) / rect.height);
      target.style.setProperty("--lg-x", `${(nx * 100).toFixed(1)}%`);
      target.style.setProperty("--lg-y", `${(ny * 100).toFixed(1)}%`);
      target.setAttribute("data-liquid-lit", "");

      if (isTiltSurface && !pointerIsTouch && finePointer.matches) {
        const px = clamp(nx * 2 - 1);
        const py = clamp(ny * 2 - 1);
        target.style.setProperty("--depth-px", px.toFixed(3));
        target.style.setProperty("--depth-py", py.toFixed(3));
        target.setAttribute("data-depth-active", "");
      }
    };

    const track = (event: PointerEvent) => {
      if (reducedMotion.matches) return;
      const isTouch = event.pointerType === "touch";
      if (!isTouch && !finePointer.matches) return;

      const selector = isTouch ? TOUCH_LIGHT_SELECTOR : DESKTOP_LIGHT_SELECTOR;
      const rawEl =
        event.target instanceof Element
          ? event.target.closest<HTMLElement>(selector)
          : null;
      const el =
        rawEl &&
        isDepthTargetHydrated(
          rawEl,
          hydratedRootsRef.current,
          document.readyState,
        )
          ? rawEl
          : null;
      if (el !== target) {
        release();
        target = el;
        isTiltSurface = Boolean(el && el.matches(DEPTH_TILT_SELECTOR));
      }
      if (!target) return;
      pointerX = event.clientX;
      pointerY = event.clientY;
      pointerIsTouch = isTouch;
      if (!frame) frame = requestAnimationFrame(apply);
    };

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "touch") track(event);
    };

    const onUp = (event: PointerEvent) => {
      if (event.pointerType === "touch") release();
    };

    const onScroll = () => {
      if (pointerIsTouch) {
        release();
      } else {
        rect = null;
      }
    };

    document.addEventListener("pointermove", track, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointercancel", release, { passive: true });
    document.documentElement.addEventListener("pointerleave", release);
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("blur", release);
    return () => {
      release();
      document.removeEventListener("pointermove", track);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", release);
      document.documentElement.removeEventListener("pointerleave", release);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("blur", release);
    };
  }, [hydratedRootsRef]);
}
