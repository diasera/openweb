"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { buttonClass } from "@/components/ui/button";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import type { EcosystemRoomId, EcosystemRoomSpec } from "./ecosystem-art";

/**
 * Pengontrol interaktif klien tipis untuk figur Anatomy "Mesin Ekosistem":
 * memakai `LiquidPillScrubber` terpusat sehingga pengguna dapat klik maupun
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
  const initialId = rooms[0]?.id ?? "galeri";
  const [activeId, setActiveId] = useState<EcosystemRoomId>(initialId);
  const [previewId, setPreviewId] = useState<EcosystemRoomId>(initialId);

  const shownRoom =
    rooms.find((room) => room.id === previewId) ??
    rooms.find((room) => room.id === activeId) ??
    rooms[0]!;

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
            className={buttonClass({
              variant: "outline",
              size: "sm",
              className: "text-primary-readable shrink-0 gap-1 text-xs",
            })}
          >
            Buka
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </MotionLink>
        </div>
      </div>

      {/* Pemilih 6 ruang aksesibel dengan Liquid Glass scrubber terpusat */}
      <LiquidPillScrubber
        role="tablist"
        size="sm"
        scrollable
        ariaLabel="Pilih ruang ekosistem"
        value={activeId}
        onChange={setActiveId}
        onPreviewChange={setPreviewId}
        options={rooms.map((room) => ({
          value: room.id,
          label: room.label,
          icon: (
            <span
              className="block size-1.5 rounded-full"
              style={{ backgroundColor: room.tone }}
              aria-hidden="true"
            />
          ),
        }))}
      />
    </div>
  );
}
