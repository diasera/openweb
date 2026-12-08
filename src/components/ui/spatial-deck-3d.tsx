"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { triggerHaptic } from "@/components/motion";
import { useAppearancePrefs } from "@/lib/appearance";
import { cn } from "@/lib/utils/cn";
import {
  computeSpatialDeckSlot,
  resolveDeckFlingSteps,
  shortestDeckOffset,
  wrapDeckIndex,
} from "./spatial-deck-math";

const INTERACTIVE_TARGET =
  'button, a, input, textarea, select, [role="button"], [role="slider"], [data-no-deck-drag]';

/**
 * Panggung Karusel Spasial 3D/4D Terpusat (Pola Sarang Laba-Laba):
 * - Menyusun kartu konten (Pesan Anonim, Songfess, dll.) pada busur kedalaman 3D
 *   sejati (`perspective: 1200px`, `preserve-3d`, `translateZ`, `rotateY`).
 * - Mendukung seret horizontal mulus (laptop & sentuh `touch-action: pan-y`
 *   tanpa pernah mengunci gulir vertikal), klik kartu samping untuk mengayunkannya
 *   ke depan, tombol panah kaca, navigasi keyboard, serta paralaks kamera 4D halus.
 * - Otomatis merata elegan bila pengguna mengaktifkan Mode Hemat Daya (`eco`)
 *   atau `prefers-reduced-motion: reduce`.
 */
export function SpatialDeck3D<T>({
  items,
  getKey,
  getItemLabel,
  getAccentColor,
  renderCard,
  ariaLabel = "Panggung kartu interaktif",
  cardWidthClassName = "w-[min(17.75rem,calc(100%-2.5rem))] sm:w-[22.5rem]",
  stageHeightClassName = "min-h-[16.5rem] sm:min-h-[17.75rem]",
  footerAction,
  className,
}: {
  items: readonly T[];
  getKey: (item: T) => string;
  getItemLabel: (item: T, index: number) => string;
  /** Warna aura prisma lembut opsional untuk pantulan lantai di bawah kartu aktif. */
  getAccentColor?: (item: T) => string;
  renderCard: (
    item: T,
    state: { active: boolean; offset: number; index: number },
  ) => ReactNode;
  ariaLabel?: string;
  cardWidthClassName?: string;
  stageHeightClassName?: string;
  footerAction?: ReactNode;
  className?: string;
}) {
  const { spatialMode } = useAppearancePrefs();
  const count = items.length;
  const [rawActive, setRawActive] = useState(0);
  const [dragOffset, setDragOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [compactViewport, setCompactViewport] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const cameraRef = useRef<HTMLDivElement>(null);
  const stageRectRef = useRef<DOMRect | null>(null);
  const camRafRef = useRef(0);
  const camPendingRef = useRef({ rx: "0deg", ry: "0deg" });
  const dragRafRef = useRef(0);
  const dragPendingOffsetRef = useRef(0);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocity: number;
    locked: "none" | "horizontal" | "vertical";
  } | null>(null);

  const activeIndex = count > 0 ? wrapDeckIndex(rawActive, count) : 0;
  const eco = spatialMode === "eco" || reducedMotion;

  useEffect(() => {
    const narrowMq = window.matchMedia("(max-width: 639px)");
    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setCompactViewport(narrowMq.matches);
      setReducedMotion(reduceMq.matches);
    };
    sync();
    narrowMq.addEventListener("change", sync);
    reduceMq.addEventListener("change", sync);
    return () => {
      narrowMq.removeEventListener("change", sync);
      reduceMq.removeEventListener("change", sync);
    };
  }, []);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1 || delta === 0) return;
      triggerHaptic("tick");
      setRawActive((prev) => {
        const current = wrapDeckIndex(prev, count);
        if (count >= 4) return wrapDeckIndex(current + delta, count);
        return Math.max(0, Math.min(count - 1, current + delta));
      });
    },
    [count],
  );

  const selectIndex = useCallback(
    (index: number) => {
      if (count <= 0) return;
      triggerHaptic("tick");
      setRawActive(wrapDeckIndex(index, count));
    },
    [count],
  );

  useEffect(() => {
    const invalidate = () => {
      stageRectRef.current = null;
    };
    window.addEventListener("resize", invalidate, { passive: true });
    window.addEventListener("scroll", invalidate, { passive: true });
    return () => {
      cancelAnimationFrame(camRafRef.current);
      cancelAnimationFrame(dragRafRef.current);
      window.removeEventListener("resize", invalidate);
      window.removeEventListener("scroll", invalidate);
    };
  }, []);

  // Paralaks kamera 4D super halus mengikuti posisi kursor di atas panggung (rect ter-cache + 1 RAF, 0 re-render)
  const onStagePointerEnter = useCallback(() => {
    const stage = stageRef.current;
    if (stage) stageRectRef.current = stage.getBoundingClientRect();
  }, []);

  const onStagePointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (eco || event.pointerType !== "mouse") return;
      const stage = stageRef.current;
      if (!stage) return;
      const rect = stageRectRef.current ?? (stageRectRef.current = stage.getBoundingClientRect());
      if (rect.width <= 0 || rect.height <= 0) return;
      const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
      camPendingRef.current = {
        rx: `${(-ny * 2.6).toFixed(2)}deg`,
        ry: `${(nx * 4.2).toFixed(2)}deg`,
      };
      if (!camRafRef.current) {
        camRafRef.current = requestAnimationFrame(() => {
          camRafRef.current = 0;
          const cam = cameraRef.current;
          if (!cam) return;
          cam.style.setProperty("--deck-cam-rx", camPendingRef.current.rx);
          cam.style.setProperty("--deck-cam-ry", camPendingRef.current.ry);
        });
      }
    },
    [eco],
  );

  const resetCamera = useCallback(() => {
    stageRectRef.current = null;
    cancelAnimationFrame(camRafRef.current);
    camRafRef.current = 0;
    const cam = cameraRef.current;
    if (!cam) return;
    cam.style.setProperty("--deck-cam-rx", "0deg");
    cam.style.setProperty("--deck-cam-ry", "0deg");
  }, []);

  const onPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (count <= 1 || event.button > 0) return;
      if (
        event.target instanceof Element &&
        event.target.closest(INTERACTIVE_TARGET)
      ) {
        return;
      }
      dragStateRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        lastX: event.clientX,
        lastTime: performance.now(),
        velocity: 0,
        locked: "none",
      };
    },
    [count],
  );

  const onPointerMove = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      onStagePointerMove(event);
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;

      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (drag.locked === "none") {
        if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx) * 1.15) {
          drag.locked = "vertical";
          return;
        }
        if (Math.abs(dx) > 9) {
          drag.locked = "horizontal";
          setDragging(true);
          try {
            event.currentTarget.setPointerCapture(event.pointerId);
          } catch {
            // Abaikan bila pointer sudah dilepas.
          }
        } else {
          return;
        }
      }
      if (drag.locked !== "horizontal") return;

      const now = performance.now();
      const dt = Math.max(8, now - drag.lastTime);
      drag.velocity = (event.clientX - drag.lastX) / dt;
      drag.lastX = event.clientX;
      drag.lastTime = now;

      const spread = compactViewport ? 210 : 260;
      dragPendingOffsetRef.current = Math.max(-1.6, Math.min(1.6, -dx / spread));
      if (!dragRafRef.current) {
        dragRafRef.current = requestAnimationFrame(() => {
          dragRafRef.current = 0;
          setDragOffset(dragPendingOffsetRef.current);
        });
      }
    },
    [compactViewport, onStagePointerMove],
  );

  const finishDrag = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const wasHorizontal = drag.locked === "horizontal";
      const dx = event.clientX - drag.startX;
      const velocity = drag.velocity;
      dragStateRef.current = null;
      cancelAnimationFrame(dragRafRef.current);
      dragRafRef.current = 0;
      setDragging(false);
      setDragOffset(0);

      try {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) {
          event.currentTarget.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Aman diabaikan.
      }

      if (!wasHorizontal) return;
      const steps = resolveDeckFlingSteps(dx, velocity);
      if (steps !== 0) {
        stepBy(steps);
      }
    },
    [stepBy],
  );

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.target instanceof Element && event.target.closest("input, textarea, select")) {
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        stepBy(1);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        stepBy(-1);
      } else if (event.key === "Home") {
        event.preventDefault();
        selectIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        selectIndex(count - 1);
      }
    },
    [count, selectIndex, stepBy],
  );

  if (count === 0) return null;

  const canPrev = count >= 4 || activeIndex > 0;
  const canNext = count >= 4 || activeIndex < count - 1;
  const activeFloat = activeIndex + dragOffset;
  const activeItem = items[activeIndex];
  const activeAccent =
    activeItem && getAccentColor ? getAccentColor(activeItem) : undefined;

  // Batasi jumlah titik navigasi bila pesan sangat banyak (mis. halaman /pesan dengan ratusan pesan)
  const dotWindowSize = Math.min(count, 9);
  const dotStart =
    count <= dotWindowSize
      ? 0
      : Math.max(
          0,
          Math.min(
            count - dotWindowSize,
            activeIndex - Math.floor(dotWindowSize / 2),
          ),
        );

  return (
    <div
      data-spatial-deck
      data-spatial-mode={eco ? "eco" : "4d"}
      className={cn("relative select-none", className)}
    >
      {/* Panggung 3D utama dengan perspektif nyata & orbit kamera halus */}
      <div
        ref={stageRef}
        role="region"
        aria-roledescription="karusel 3D"
        aria-label={ariaLabel}
        tabIndex={0}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerEnter={onStagePointerEnter}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onPointerLeave={resetCamera}
        className={cn(
          "relative mx-auto flex w-full touch-pan-y items-center justify-center overflow-x-clip py-6 outline-none focus-visible:ring-2 focus-visible:ring-primary/50 sm:py-8",
          dragging ? "cursor-grabbing" : count > 1 && "cursor-grab",
          stageHeightClassName,
        )}
        style={{
          perspective: eco ? "none" : "1200px",
          ...(compactViewport && count > 1
            ? {
                WebkitMaskImage:
                  "linear-gradient(to right, transparent 0%, #000 5.5%, #000 94.5%, transparent 100%)",
                maskImage:
                  "linear-gradient(to right, transparent 0%, #000 5.5%, #000 94.5%, transparent 100%)",
              }
            : null),
        }}
      >
        {/* Pantulan kaustik prisma + bayangan levitasi lembut (radial-gradient murni, 0 blur GPU) */}
        {!eco && (
          <>
            {activeAccent && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-1/2 h-56 w-88 -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500 sm:h-64 sm:w-[28rem]"
                style={{
                  backgroundImage: `radial-gradient(closest-side, ${activeAccent} 0%, transparent 74%)`,
                }}
              />
            )}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-1/2 h-12 w-64 -translate-x-1/2 rounded-full opacity-90 sm:w-80"
              style={{
                backgroundImage:
                  "radial-gradient(closest-side, rgb(15 23 42 / 0.16) 0%, transparent 72%)",
              }}
            />
          </>
        )}

        <div
          ref={cameraRef}
          className="relative flex w-full items-center justify-center"
          style={{
            transformStyle: eco ? "flat" : "preserve-3d",
            transform: eco
              ? undefined
              : "rotateX(calc(var(--deck-cam-rx, 0deg) + var(--gyro-y, 0) * -4deg)) rotateY(calc(var(--deck-cam-ry, 0deg) + var(--gyro-x, 0) * 6deg))",
            transition: dragging
              ? "none"
              : "transform 360ms var(--motion-ease-out)",
          }}
        >
          {items.map((item, index) => {
            const offset = shortestDeckOffset(index, activeFloat, count);
            const slot = computeSpatialDeckSlot(offset, {
              compact: compactViewport,
              eco,
            });
            if (!slot.visible) return null;

            const isActive = index === activeIndex && Math.abs(dragOffset) < 0.35;
            const transform = eco
              ? `translate3d(${slot.x}px, 0px, 0px) scale(${slot.scale})`
              : `translate3d(${slot.x}px, ${slot.y}px, ${slot.z}px) rotateX(${slot.rotateX}deg) rotateY(${slot.rotateY}deg) rotateZ(${slot.rotateZ}deg) scale(${slot.scale})`;

            return (
              <div
                key={getKey(item)}
                data-deck-card
                data-deck-active={isActive ? "true" : "false"}
                style={{
                  transform,
                  opacity: slot.opacity,
                  zIndex: slot.zIndex,
                  transformStyle: eco ? "flat" : "preserve-3d",
                  transition: dragging
                    ? "opacity 120ms ease-out"
                    : "transform 520ms var(--motion-spring), opacity 320ms var(--motion-ease-out)",
                }}
                className={cn(
                  "absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2",
                  cardWidthClassName,
                )}
              >
                <div
                  className={cn(
                    "relative",
                    !isActive && "pointer-events-none",
                    isActive && !eco && !dragging && "spatial-deck-float",
                  )}
                  inert={!isActive}
                  style={{ transformStyle: eco ? "flat" : "preserve-3d" }}
                >
                  {renderCard(item, { active: isActive, offset, index })}
                </div>

                {!isActive && (
                  <button
                    type="button"
                    aria-label={getItemLabel(item, index)}
                    onClick={() => selectIndex(index)}
                    className="absolute inset-0 z-40 cursor-pointer rounded-[2.25rem] bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Panah navigasi kaca cair kiri & kanan (di samping pada desktop; pindah ke bilah bawah di mobile agar tidak menginjak kartu) */}
        {count > 1 && !compactViewport && (
          <>
            <button
              type="button"
              data-liquid-jelly
              disabled={!canPrev}
              onClick={() => stepBy(-1)}
              aria-label="Kartu sebelumnya"
              className="glass-button motion-pressable absolute left-1 top-1/2 z-40 grid size-9 -translate-y-1/2 place-items-center rounded-full text-foreground shadow-sm transition-opacity disabled:pointer-events-none disabled:opacity-30 sm:left-2 sm:size-10"
            >
              <ChevronLeft className="size-4.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              data-liquid-jelly
              disabled={!canNext}
              onClick={() => stepBy(1)}
              aria-label="Kartu berikutnya"
              className="glass-button motion-pressable absolute right-1 top-1/2 z-40 grid size-9 -translate-y-1/2 place-items-center rounded-full text-foreground shadow-sm transition-opacity disabled:pointer-events-none disabled:opacity-30 sm:right-2 sm:size-10"
            >
              <ChevronRight className="size-4.5" aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      {/* Bilah kontrol bawah: terpusat simetris di desktop, rata kiri-kanan bersama panah di mobile */}
      <div
        className={cn(
          "mt-1 flex flex-wrap items-center justify-between gap-2 px-0.5 sm:gap-3 sm:px-1",
          !footerAction && "sm:justify-center",
        )}
      >
        <div className="flex items-center gap-2">
          <span className="glass-pill-subtle text-foreground inline-flex items-center gap-2 rounded-full px-3 py-1 text-caption2 font-semibold tabular-nums">
            <span
              aria-hidden="true"
              className="bg-primary size-1.5 rounded-full"
            />
            <span>
              {String(activeIndex + 1).padStart(2, "0")} /{" "}
              {String(count).padStart(2, "0")}
            </span>
          </span>

          {count > 1 && !compactViewport && (
            <div
              role="tablist"
              aria-label="Pilih posisi kartu 3D"
              className="flex items-center"
            >
              {Array.from({ length: dotWindowSize }, (_, i) => {
                const idx = dotStart + i;
                const current = idx === activeIndex;
                return (
                  <button
                    key={idx}
                    type="button"
                    role="tab"
                    aria-selected={current}
                    aria-label={`Kartu ke-${idx + 1}`}
                    onClick={() => selectIndex(idx)}
                    className="group/dot grid min-h-6 min-w-6 place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        "h-2 rounded-full transition-all duration-300",
                        current
                          ? "bg-primary w-5"
                          : "bg-foreground/22 group-hover/dot:bg-foreground/45 w-2 dark:bg-white/25 dark:group-hover/dot:bg-white/50",
                      )}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {count > 1 && compactViewport && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-liquid-jelly
                disabled={!canPrev}
                onClick={() => stepBy(-1)}
                aria-label="Kartu sebelumnya"
                className="glass-button motion-pressable grid size-9 place-items-center rounded-full text-foreground shadow-xs transition-opacity disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                data-liquid-jelly
                disabled={!canNext}
                onClick={() => stepBy(1)}
                aria-label="Kartu berikutnya"
                className="glass-button motion-pressable grid size-9 place-items-center rounded-full text-foreground shadow-xs transition-opacity disabled:pointer-events-none disabled:opacity-30"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </button>
            </div>
          )}
          {footerAction}
        </div>
      </div>
    </div>
  );
}
