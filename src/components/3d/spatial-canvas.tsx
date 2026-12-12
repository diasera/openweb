"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ACESFilmicToneMapping,
  Mesh,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  WebGLRenderer,
  type BufferGeometry,
  type Material,
  type Object3D,
  type Texture,
} from "three";
import { cn } from "@/lib/utils/cn";
import { computeAdaptiveDpr } from "./math";
import { openGraphicsContext, useGraphics } from "./graphics-provider";
import {
  observeThemeChanges,
  readThemePalette3D,
  type ThemePalette3D,
} from "./theme-bridge";
import { createStudioEnvironment } from "./studio-env";

export interface SpatialSceneContext {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  canvas: HTMLCanvasElement;
  palette: ThemePalette3D;
  isCoarseTouch: boolean;
  reducedMotion: boolean;
  /** Paksa render 1 frame (berguna saat reduced-motion & interaksi klik). */
  requestPaint: () => void;
}

export interface SpatialSceneController {
  /** Dipanggil setiap frame animasi aktif. */
  onFrame?: (dt: number, elapsed: number) => void;
  /** Dipanggil saat ukuran kanvas berubah. */
  onResize?: (width: number, height: number) => void;
  /** Dipanggil otomatis saat tema (Terang/Gelap atau preset Admin) berubah. */
  onThemeChange?: (palette: ThemePalette3D) => void;
  /** Dipanggil saat komponen unmount untuk membersihkan sumber daya tambahan. */
  dispose?: () => void;
}

function disposeMaterialTextures(mat: Material) {
  const record = mat as unknown as Record<string, unknown>;
  for (const value of Object.values(record)) {
    if (value && typeof value === "object" && "isTexture" in value) {
      (value as Texture).dispose();
    }
  }
}

/**
 * Pembersih GPU rekursif untuk seluruh scene Three.js agar 0 memory leak saat
 * berpindah rute atau membuka/menutup modal berulang kali.
 */
export function disposeSceneResources(root: Object3D) {
  root.traverse((obj) => {
    const mesh = obj as Mesh;
    if ("geometry" in mesh && mesh.geometry) {
      (mesh.geometry as BufferGeometry).dispose();
    }
    if ("material" in mesh && mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        disposeMaterialTextures(mat);
        mat.dispose();
      }
    }
  });
}

/**
 * Host WebGL2 Three.js tunggal & terpusat (Pola Sarang Laba-Laba):
 * - Satu siklus hidup yang disiplin: ResizeObserver, adaptive DPR, jeda otomatis
 *   saat offscreen (IntersectionObserver) & tab tersembunyi (visibilitychange).
 * - Menghormati `prefers-reduced-motion: reduce` (melukis 1 frame 3D statis
 *   yang tajam, 0% beban GPU idle), `prefers-contrast: more`, & `forced-colors`.
 * - Menangani `webglcontextlost` dan jatuh mulus ke `fallback` bila WebGL absen.
 */
export function SpatialCanvas({
  setup,
  fov = 38,
  cameraPosition = [0, 0, 6],
  maxDesktopDpr = 1.75,
  maxTouchDpr = 1.35,
  fpsCap,
  paused = false,
  withStudioEnv = true,
  className,
  canvasClassName,
  ariaLabel,
  ariaHidden = false,
  role,
  fallback,
  dataAttr,
}: {
  setup: (ctx: SpatialSceneContext) => SpatialSceneController | void;
  fov?: number;
  cameraPosition?: readonly [number, number, number];
  maxDesktopDpr?: number;
  maxTouchDpr?: number;
  /** Batas FPS opsional (mis. 30 untuk backdrop ambien agar hemat baterai). */
  fpsCap?: number;
  /** Jeda paksa dari luar (mis. saat dialog modal menutup layar). */
  paused?: boolean;
  withStudioEnv?: boolean;
  className?: string;
  canvasClassName?: string;
  ariaLabel?: string;
  ariaHidden?: boolean;
  role?: string;
  fallback?: ReactNode;
  dataAttr?: Record<string, string | undefined>;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const setupRef = useRef(setup);
  const pausedRef = useRef(paused);
  const pauseHookRef = useRef<(() => void) | null>(null);
  const [failed, setFailed] = useState(false);
  const { enabled, reportFailure } = useGraphics();
  const [camX, camY, camZ] = cameraPosition;

  useEffect(() => {
    setupRef.current = setup;
  }, [setup]);

  useEffect(() => {
    pausedRef.current = paused;
    pauseHookRef.current?.();
  }, [paused]);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!enabled || !host || !canvas) return;

    const reducedMotionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const coarseTouchMq = window.matchMedia("(hover: none) and (pointer: coarse)");

    let disposed = false;
    const triggerFallback = () => {
      queueMicrotask(() => {
        if (!disposed) {
          setFailed(true);
          reportFailure();
        }
      });
    };

    const context = openGraphicsContext(canvas, {
      alpha: true,
      antialias: !coarseTouchMq.matches,
      powerPreference: "default",
    });
    if (!context) {
      triggerFallback();
      return () => {
        disposed = true;
      };
    }

    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({
        canvas,
        context,
        alpha: true,
        antialias: !coarseTouchMq.matches,
        powerPreference: "default",
        preserveDrawingBuffer: false,
      });
    } catch {
      triggerFallback();
      return () => {
        disposed = true;
      };
    }

    renderer.outputColorSpace = SRGBColorSpace;
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setClearColor(0x000000, 0);

    const scene = new Scene();
    const camera = new PerspectiveCamera(fov, 1, 0.1, 100);
    camera.position.set(camX, camY, camZ);

    const palette = readThemePalette3D();
    const makeEnvironment = (colors: ThemePalette3D) =>
      createStudioEnvironment(renderer, colors, coarseTouchMq.matches ? 128 : 256);
    let envHandle = withStudioEnv ? makeEnvironment(palette) : null;
    if (envHandle) {
      scene.environment = envHandle.target.texture;
    }

    let contextLost = false;
    let visible = true;
    let themeDirty = false;
    let pendingPalette: ThemePalette3D | null = null;
    let rafId = 0;
    let needsPaint = false;
    let elapsed = 0;
    let lastTs = performance.now();
    let lastPaintTs = 0;
    const minFrameMs = fpsCap ? 1000 / fpsCap : 0;
    const isHalted = () =>
      disposed ||
      contextLost ||
      document.hidden ||
      !visible ||
      pausedRef.current ||
      reducedMotionMq.matches;

    const controllerBox: { current: SpatialSceneController | void } = {
      current: undefined,
    };

    const paintOnce = (dt: number) => {
      if (disposed || contextLost) return;
      if (!visible || document.hidden || pausedRef.current) {
        needsPaint = true;
        return;
      }
      needsPaint = false;
      controllerBox.current?.onFrame?.(dt, elapsed);
      renderer.render(scene, camera);
    };

    // Interaksi beruntun berbagi satu frame. Loop aktif sudah menggambar
    // perubahan berikutnya, termasuk tekstur yang selesai dimuat.
    const requestPaint = () => {
      if (disposed || contextLost || rafId || !reducedMotionMq.matches) return;
      if (document.hidden || !visible || pausedRef.current) {
        needsPaint = true;
        return;
      }
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        paintOnce(0);
      });
    };

    let lastWidth = 0;
    let lastHeight = 0;
    const syncSize = (rect: Pick<DOMRect, "width" | "height">) => {
      const width = Math.max(1, Math.round(rect.width));
      const height = Math.max(1, Math.round(rect.height));
      const dpr = computeAdaptiveDpr(
        window.devicePixelRatio || 1,
        coarseTouchMq.matches,
        maxDesktopDpr,
        maxTouchDpr,
      );
      if (width === lastWidth && height === lastHeight && renderer.getPixelRatio() === dpr) {
        return false;
      }
      lastWidth = width;
      lastHeight = height;
      renderer.setDrawingBufferSize(width, height, dpr);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      controllerBox.current?.onResize?.(width, height);
      return true;
    };

    controllerBox.current = setupRef.current({
      renderer,
      scene,
      camera,
      canvas,
      palette,
      isCoarseTouch: coarseTouchMq.matches,
      reducedMotion: reducedMotionMq.matches,
      requestPaint,
    });

    syncSize(host.getBoundingClientRect());
    paintOnce(0);
    canvas.style.opacity = "1";

    const applyThemeNow = (next: ThemePalette3D) => {
      themeDirty = false;
      pendingPalette = null;
      if (withStudioEnv && !contextLost) {
        const nextEnv = makeEnvironment(next);
        scene.environment = nextEnv.target.texture;
        envHandle?.dispose();
        envHandle = nextEnv;
      }
      controllerBox.current?.onThemeChange?.(next);
      paintOnce(0);
    };

    const flushPendingTheme = () => {
      if (themeDirty && pendingPalette && !disposed && !contextLost) {
        applyThemeNow(pendingPalette);
      }
    };

    const loop = (now: number) => {
      rafId = 0;
      if (isHalted()) return;
      if (minFrameMs > 0 && now - lastPaintTs < minFrameMs) {
        rafId = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      lastPaintTs = now;
      elapsed += dt;
      paintOnce(dt);
      rafId = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (visible && !document.hidden && !pausedRef.current) {
        flushPendingTheme();
        if (needsPaint && reducedMotionMq.matches) requestPaint();
      }
      if (isHalted() || rafId) {
        return;
      }
      lastTs = performance.now();
      rafId = requestAnimationFrame(loop);
    };

    const stopLoop = () => {
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    pauseHookRef.current = () => {
      if (pausedRef.current) stopLoop();
      else startLoop();
    };

    const ro = new ResizeObserver(([entry]) => {
      if (entry && syncSize(entry.contentRect)) paintOnce(0);
    });
    ro.observe(host);

    const io = new IntersectionObserver(
      (entries) => {
        visible = entries[0]?.isIntersecting ?? true;
        if (visible) startLoop();
        else stopLoop();
      },
      { threshold: 0.01 },
    );
    io.observe(host);

    const onVisibility = () => {
      if (document.hidden) stopLoop();
      else startLoop();
    };
    document.addEventListener("visibilitychange", onVisibility);

    const onMotionChange = () => {
      stopLoop();
      if (reducedMotionMq.matches) {
        paintOnce(0);
      } else {
        startLoop();
      }
    };
    reducedMotionMq.addEventListener("change", onMotionChange);

    const onContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      stopLoop();
      canvas.style.opacity = "0";
      setFailed(true);
      reportFailure();
    };
    canvas.addEventListener("webglcontextlost", onContextLost);

    const unobserveTheme = observeThemeChanges((next) => {
      if (!visible || document.hidden || pausedRef.current) {
        themeDirty = true;
        pendingPalette = next;
        return;
      }
      applyThemeNow(next);
    });

    startLoop();

    return () => {
      disposed = true;
      pauseHookRef.current = null;
      stopLoop();
      unobserveTheme();
      ro.disconnect();
      io.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      reducedMotionMq.removeEventListener("change", onMotionChange);
      canvas.removeEventListener("webglcontextlost", onContextLost);
      controllerBox.current?.dispose?.();
      envHandle?.dispose();
      disposeSceneResources(scene);
      renderer.dispose();
    };
  }, [camX, camY, camZ, enabled, fov, fpsCap, maxDesktopDpr, maxTouchDpr, reportFailure, withStudioEnv]);

  if (failed || !enabled) {
    return fallback ?? null;
  }

  return (
    <div
      ref={hostRef}
      role={role}
      aria-label={ariaLabel}
      aria-hidden={ariaHidden || undefined}
      className={cn("relative h-full w-full overflow-hidden", className)}
      {...dataAttr}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className={cn(
          "block h-full w-full opacity-0 transition-opacity duration-500",
          canvasClassName,
        )}
      />
    </div>
  );
}
