"use client";

import { useState, type ReactNode } from "react";
import { ArrowUpRight } from "lucide-react";
import { LayoutPill, MotionLink } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import type { EcosystemRoomId, EcosystemRoomSpec } from "./ecosystem-art";

/**
 * Pengontrol interaktif klien tipis untuk figur Anatomy "Mesin Ekosistem":
 * menyinkronkan klik/fokus tab modul dengan sorotan pada part SVG statis dari
 * Server Component + readout langsung + tautan menuju setiap ruang.
 */
export function EcosystemLive({
  rooms,
  art,
}: {
  rooms: readonly EcosystemRoomSpec[];
  art: ReactNode;
}) {
  const [activeId, setActiveId] = useState<EcosystemRoomId>(rooms[0]?.id ?? "galeri");
  const activeRoom = rooms.find((room) => room.id === activeId) ?? rooms[0]!;

  return (
    <div className="space-y-4">
      {/* Kanvas figur isometrik: part aktif disorot lewat CSS attribute selector tanpa re-render path */}
      <div
        data-active-room={activeId}
        className="border-border/70 bg-surface-2/35 relative overflow-hidden rounded-2xl border"
      >
        <style>{`
          [data-active-room] [data-anatomy-part] {
            transition: opacity 220ms ease, transform 280ms cubic-bezier(0.16, 1, 0.3, 1);
            transform-box: fill-box;
            transform-origin: center;
            opacity: 0.52;
          }
          [data-active-room="${activeId}"] [data-anatomy-part="${activeId}"] {
            opacity: 1;
            transform: translateY(-5px);
          }
          @media (prefers-reduced-motion: reduce) {
            [data-active-room="${activeId}"] [data-anatomy-part="${activeId}"] {
              transform: none;
            }
          }
        `}</style>
        {art}

        {/* Lencana readout langsung di sudut bawah figur */}
        <div className="border-border/60 bg-surface/90 absolute inset-x-3 bottom-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 backdrop-blur-md">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span
                className="inline-block size-2 rounded-full"
                style={{ backgroundColor: activeRoom.tone }}
                aria-hidden="true"
              />
              <span className="font-display text-sm font-bold">{activeRoom.label}</span>
              <span className="bg-surface-2 text-muted rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold">
                {activeRoom.metric}
              </span>
            </div>
            <p className="text-muted mt-0.5 truncate text-xs">{activeRoom.summary}</p>
          </div>
          <MotionLink
            href={activeRoom.href}
            className="motion-pressable text-primary-readable hover:bg-primary/10 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors"
          >
            Buka
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </MotionLink>
        </div>
      </div>

      {/* Pemilih 6 ruang aksesibel */}
      <div
        role="tablist"
        aria-label="Pilih ruang ekosistem"
        className="flex flex-wrap items-center gap-1.5"
      >
        {rooms.map((room) => {
          const selected = room.id === activeId;
          return (
            <button
              key={room.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveId(room.id)}
              onMouseEnter={() => setActiveId(room.id)}
              className={cn(
                "motion-pressable relative rounded-full px-3 py-1.5 text-xs font-semibold transition-colors",
                selected
                  ? "text-foreground"
                  : "bg-surface-2/70 text-muted hover:text-foreground",
              )}
            >
              {selected && (
                <LayoutPill
                  layoutId="anatomy-room-pill"
                  className="bg-surface border-border/80 border shadow-2xs"
                />
              )}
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
      </div>
    </div>
  );
}
