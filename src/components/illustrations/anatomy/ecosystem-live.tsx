"use client";

import { useCallback, useRef, useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import { ArrowUpRight } from "lucide-react";
import { MotionLink, useLiquidScrub } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import type { EcosystemRoomId, EcosystemRoomSpec } from "./ecosystem-art";

/**
 * Pengontrol interaktif klien tipis untuk figur Anatomy "Mesin Ekosistem":
 * memakai `useLiquidScrub` iOS 26 Presisi sehingga pengguna dapat klik maupun
 * menggeser jari melintasi 6 modul arsitektur untuk menyorot part SVG isometrik
 * secara waktu nyata.
 */
export function EcosystemLive({
  rooms,
  art,
}: {
  rooms: readonly EcosystemRoomSpec[];
  art: ReactNode;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [activeId, setActiveId] = useState<EcosystemRoomId>(rooms[0]?.id ?? "galeri");
  const activeIndex = Math.max(
    0,
    rooms.findIndex((room) => room.id === activeId),
  );

  const handleCommit = useCallback(
    (index: number) => {
      const target = rooms[index];
      if (target) setActiveId(target.id);
    },
    [rooms],
  );

  const scrub = useLiquidScrub(trackRef, {
    activeIndex,
    itemSelector: "[data-room-index]",
    onCommit: handleCommit,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  const shownRoom = rooms[scrub.previewIndex] ?? rooms[activeIndex] ?? rooms[0]!;

  return (
    <div className="space-y-4">
      <div
        data-active-room={shownRoom.id}
        className="glass-well overflow-hidden rounded-2xl"
      >
        <style>{`
          [data-active-room] [data-anatomy-part] {
            transition: opacity 220ms ease, transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
            transform-box: fill-box;
            transform-origin: center;
            opacity: 0.56;
          }
          [data-active-room="${shownRoom.id}"] [data-anatomy-part="${shownRoom.id}"] {
            opacity: 1;
            transform: translateY(-6px);
          }
          @media (prefers-reduced-motion: reduce) {
            [data-active-room="${shownRoom.id}"] [data-anatomy-part="${shownRoom.id}"] {
              transform: none;
            }
          }
        `}</style>
        <div className="p-2 sm:p-4">{art}</div>

        {/* Readout langsung di bawah kanvas — bebas tumpuk & bebas potong di mobile */}
        <div className="glass-card flex flex-wrap items-center justify-between gap-3 border-x-0 border-b-0 border-t border-white/40 px-4 py-3.5 shadow-none dark:border-white/10">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-block size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: shownRoom.tone }}
                aria-hidden="true"
              />
              <span className="font-display text-sm font-bold">{shownRoom.label}</span>
              <span className="glass-pill-subtle text-muted rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                {shownRoom.metric}
              </span>
            </div>
            <p className="text-muted mt-1 text-xs leading-relaxed">
              {shownRoom.summary}
            </p>
          </div>
          <MotionLink
            href={shownRoom.href}
            className="motion-pressable bg-primary/10 text-primary-readable hover:bg-primary/16 inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full px-3.5 text-xs font-semibold transition-colors"
          >
            Buka
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </MotionLink>
        </div>
      </div>

      {/* Pemilih 6 ruang aksesibel dengan Liquid Glass scrubber */}
      <div className="no-scrollbar -mx-1 overflow-x-auto px-1 py-1">
        <m.div
          ref={trackRef}
          role="tablist"
          aria-label="Pilih ruang ekosistem"
          data-liquid-interactive
          data-scrubbing={scrub.dragging || undefined}
          data-lifted={scrub.lifted || undefined}
          {...scrub.handlers}
          style={{
            x: scrub.containerMotion.x,
            y: scrub.containerMotion.y,
            scaleX: scrub.containerMotion.scaleX,
            scaleY: scrub.containerMotion.scaleY,
            transformOrigin: scrub.containerOrigin,
          }}
          className="liquid-pill-track relative inline-flex w-max touch-pan-y select-none items-center gap-0.5 overflow-visible rounded-full p-1"
        >
          {scrub.ready && (
            <m.span
              aria-hidden="true"
              data-dragging={scrub.dragging ? "true" : "false"}
              data-lifted={scrub.lifted ? "true" : "false"}
              className={cn(
                "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
                scrub.lifted ? "z-20" : "z-0",
              )}
              style={{
                x: scrub.motionValues.x,
                y: scrub.motionValues.y,
                width: scrub.motionValues.width,
                height: scrub.motionValues.height,
                scaleX: scrub.motionValues.scaleX,
                scaleY: scrub.motionValues.scaleY,
              }}
            />
          )}

          {rooms.map((room, idx) => {
            const selected = room.id === activeId;
            const highlighted = !scrub.lifted && scrub.previewIndex === idx;
            return (
              <button
                key={room.id}
                type="button"
                role="tab"
                data-room-index={idx}
                aria-selected={selected}
                onClick={() => setActiveId(room.id)}
                onMouseEnter={() => {
                  if (!scrub.dragging) setActiveId(room.id);
                }}
                className={cn(
                  "motion-pressable relative z-10 min-h-9 shrink-0 touch-pan-y select-none rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors",
                  highlighted
                    ? "text-foreground"
                    : "text-muted hover:text-foreground",
                )}
              >
                <span className="relative z-10 inline-flex items-center gap-1.5">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: room.tone }}
                    aria-hidden="true"
                  />
                  {room.label}
                </span>
              </button>
            );
          })}

          {scrub.ready && (
            <m.div
              aria-hidden="true"
              style={{ clipPath: scrub.loupeClipPath }}
              className={cn(
                "pointer-events-none absolute inset-0 z-30 inline-flex items-center gap-0.5 p-1 transition-opacity duration-150",
                scrub.lifted ? "opacity-100" : "opacity-0",
              )}
            >
              {rooms.map((room) => (
                <span
                  key={`room-loupe-${room.id}`}
                  className="inline-flex min-h-9 shrink-0 items-center rounded-full px-3.5 py-1.5 text-xs font-semibold text-foreground"
                >
                  <span className="inline-flex origin-center scale-[1.08] items-center gap-1.5">
                    <span
                      className="size-1.5 rounded-full"
                      style={{ backgroundColor: room.tone }}
                      aria-hidden="true"
                    />
                    {room.label}
                  </span>
                </span>
              ))}
            </m.div>
          )}
        </m.div>
      </div>
    </div>
  );
}
