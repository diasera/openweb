"use client";

import { useCallback, useRef, useState } from "react";
import * as m from "motion/react-m";
import { useLiquidScrub } from "@/components/motion";
import { Chip } from "@/components/ui/chip";
import { useHydrated, useNow } from "@/lib/hooks/use-now";
import { countdownParts } from "@/lib/utils/time";
import {
  compactCountdown,
  eventClockIntervalMs,
  eventEndMs,
  eventPhase,
  type EventTiming,
} from "@/lib/agenda/status";
import { cn } from "@/lib/utils/cn";

const UNITS = [
  ["days", "hari"],
  ["hours", "jam"],
  ["minutes", "menit"],
  ["seconds", "detik"],
] as const;

type UnitKey = (typeof UNITS)[number][0];

function formatUnitInsight(key: UnitKey, msRemaining: number): string {
  const safeMs = Math.max(0, msRemaining);
  const totalSeconds = Math.floor(safeMs / 1000);
  const totalMinutes = Math.floor(totalSeconds / 60);
  const totalHours = Math.floor(totalMinutes / 60);
  const totalDays = Math.floor(totalHours / 24);
  const fmt = (n: number) => n.toLocaleString("id-ID");

  if (key === "days") {
    return totalDays > 0
      ? `${fmt(totalDays)} hari menuju mulai acara`
      : "Kurang dari 24 jam menuju acara";
  }
  if (key === "hours") {
    return `Total ${fmt(totalHours)} jam tersisa`;
  }
  if (key === "minutes") {
    return `Total ${fmt(totalMinutes)} menit tersisa`;
  }
  return `Berdetak langsung · ${fmt(totalSeconds)} detik lagi`;
}

/**
 * Angka dua digit yang berganti per digit: hanya digit yang berubah dipasang
 * ulang (key = posisi + nilai) sehingga ia "jatuh" masuk (.motion-digit),
 * sementara digit lain diam — efek flip-clock tanpa library.
 */
function RollingNumber({ value }: { value: number }) {
  const digits = String(Math.max(0, value)).padStart(2, "0").split("");
  return (
    <span className="inline-flex overflow-hidden tabular-nums" aria-hidden="true">
      {digits.map((digit, position) => (
        <span
          key={`${digits.length - position}-${digit}`}
          className="motion-digit inline-block min-w-[0.65em] text-center"
        >
          {digit}
        </span>
      ))}
    </span>
  );
}

/**
 * Hitung mundur interaktif Liquid Glass (Pola Sarang Laba-Laba):
 * - Memakai `useLiquidScrub` terpusat sehingga blok `hari · jam · menit · detik`
 *   mendukung geser horizontal melintasi satuan waktu, lensa pembesar kaca bening
 *   yang meluncur & mengembang elastis, serta cubitan jeli penjaga volume vertikal.
 */
export function EventCountdown({
  event,
  className,
}: {
  event: EventTiming;
  className?: string;
}) {
  const current = useNow();
  const phase = current === null ? null : eventPhase(event, current);
  const [activeUnit, setActiveUnit] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);

  const handleCommit = useCallback((index: number) => {
    setActiveUnit(index);
  }, []);

  const scrub = useLiquidScrub(trackRef, {
    activeIndex: activeUnit,
    itemSelector: "[data-countdown-unit]",
    onCommit: handleCommit,
    disabled: current === null || phase !== "upcoming",
    measureKey: phase ?? "loading",
    verticalPinch: true,
    horizontalOverdrag: true,
    popOutScale: 1.14,
  });

  if (current === null || phase === null) {
    return (
      <div className={cn("space-y-2.5", className)} aria-hidden="true">
        <div className="liquid-pill-track grid w-full grid-cols-4 gap-1.5 rounded-2xl p-1.5 sm:gap-2 sm:p-2">
          {UNITS.map(([key, label]) => (
            <div
              key={key}
              className="rounded-xl px-2 py-2.5 text-center"
            >
              <span className="text-muted/45 block font-display text-2xl font-bold tabular-nums leading-tight sm:text-title1">
                --
              </span>
              <span className="text-muted block text-caption2 font-semibold uppercase tracking-wide">
                {label}
              </span>
            </div>
          ))}
        </div>
        <div className="h-4" />
      </div>
    );
  }

  if (phase !== "upcoming") {
    return (
      <div
        data-liquid-jelly
        className={cn(
          "liquid-pill-track inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold text-primary-readable",
          className,
        )}
        role="status"
      >
        {phase === "ongoing" && <span className="motion-live-dot size-2" aria-hidden="true" />}
        {phase === "ongoing" ? "Sedang berlangsung" : "Acara selesai"}
      </div>
    );
  }

  const remainingMs = Math.max(0, Date.parse(event.starts_at) - current);
  const parts = countdownParts(remainingMs);
  const spoken = `${parts.days} hari ${parts.hours} jam ${parts.minutes} menit lagi`;
  const focusedIndex = scrub.previewIndex >= 0 ? scrub.previewIndex : activeUnit;
  const focusedKey = UNITS[focusedIndex]?.[0] ?? "days";
  // Denyut detik mulus 0..100% di dalam bilah kaca bawah agar kartu terasa hidup.
  const minuteProgress = Math.max(4, Math.min(100, ((60 - parts.seconds) / 60) * 100));

  return (
    <div
      className={cn("space-y-2.5", className)}
      role="timer"
      aria-label={`Hitung mundur acara: ${spoken}`}
    >
      <m.div
        ref={trackRef}
        data-liquid-scrub
        data-countdown-scrub
        data-scrubbing={scrub.dragging || undefined}
        data-pinching={scrub.pinching || undefined}
        data-lifted={scrub.lifted || undefined}
        style={{
          x: scrub.containerMotion.x,
          y: scrub.containerMotion.y,
          scaleX: scrub.containerMotion.scaleX,
          scaleY: scrub.containerMotion.scaleY,
          transformOrigin: scrub.containerOrigin,
        }}
        {...scrub.handlers}
        className="liquid-pill-track relative touch-none select-none overflow-visible rounded-2xl p-1.5 sm:p-2"
      >
        {scrub.ready && (
          <m.span
            aria-hidden="true"
            data-dragging={scrub.dragging ? "true" : "false"}
            data-lifted={scrub.lifted ? "true" : "false"}
            className={cn(
              "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-xl",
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

        <m.div
          style={{ clipPath: scrub.baseCutoutClipPath }}
          className="z-10 grid w-full grid-cols-4 gap-1.5 sm:gap-2"
        >
          {UNITS.map(([key, label], index) => {
            const highlighted = !scrub.lifted && focusedIndex === index;
            return (
              <button
                key={key}
                type="button"
                data-countdown-unit={index}
                aria-pressed={activeUnit === index}
                onClick={() => setActiveUnit(index)}
                className={cn(
                  "flex flex-col items-center justify-center rounded-xl px-1.5 py-2.5 text-center transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary-readable",
                  highlighted ? "text-primary-readable" : "text-foreground",
                )}
              >
                <span className="block font-display text-2xl font-bold tabular-nums leading-tight sm:text-title1">
                  <RollingNumber value={parts[key]} />
                </span>
                <span
                  className={cn(
                    "mt-0.5 block text-caption2 font-semibold uppercase tracking-wide",
                    highlighted ? "text-primary-readable" : "text-muted",
                  )}
                >
                  {label}
                </span>
              </button>
            );
          })}
        </m.div>

        {scrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 grid grid-cols-4 gap-1.5 p-1.5 transition-opacity duration-150 sm:gap-2 sm:p-2",
              scrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            {UNITS.map(([key, label]) => (
              <span
                key={`loupe-${key}`}
                className="flex flex-col items-center justify-center rounded-xl px-1.5 py-2.5 text-center text-primary-readable"
              >
                <span className="origin-center scale-[1.09]">
                  <span className="block font-display text-2xl font-bold tabular-nums leading-tight sm:text-title1">
                    {String(Math.max(0, parts[key])).padStart(2, "0")}
                  </span>
                  <span className="mt-0.5 block text-caption2 font-semibold uppercase tracking-wide">
                    {label}
                  </span>
                </span>
              </span>
            ))}
          </m.div>
        )}
      </m.div>

      <div className="flex items-center justify-between gap-3 px-1 text-caption1">
        <span className="text-muted inline-flex items-center gap-1.5 font-medium tabular-nums">
          <span className="motion-live-dot size-1.5 shrink-0" aria-hidden="true" />
          <span>{formatUnitInsight(focusedKey, remainingMs)}</span>
        </span>
        <span
          aria-hidden="true"
          className="liquid-pill-track hidden h-1.5 w-16 shrink-0 overflow-hidden rounded-full sm:block"
        >
          <span
            className="gloss bg-primary block h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${minuteProgress}%` }}
          />
        </span>
      </div>
    </div>
  );
}

/**
 * Lencana status waktu nyata ringkas ("Berlangsung", "Besok", "H-5") untuk
 * header kartu agenda bergaya editorial modern.
 */
export function EventStatusBadge({ event }: { event: EventTiming }) {
  const hydrated = useHydrated();
  const intervalMs = eventClockIntervalMs(event);
  const tick = useNow(intervalMs ?? 60_000, intervalMs !== null);
  if (!hydrated) return null;
  const current = tick ?? eventEndMs(event) + 1;
  const phase = eventPhase(event, current);
  if (phase === "past") {
    return (
      <Chip variant="outline" data-liquid-jelly className="text-muted shrink-0 px-2.5 py-0.5 text-caption2 font-semibold">
        Selesai
      </Chip>
    );
  }
  const label = compactCountdown(event, current);
  if (!label) return null;

  if (phase === "ongoing") {
    return (
      <Chip variant="success" data-liquid-jelly className="shrink-0 gap-1.5 px-2.5 py-0.5 text-caption2 font-bold">
        <span className="motion-live-dot size-1.75" aria-hidden="true" />
        Berlangsung
      </Chip>
    );
  }

  return (
    <Chip variant="softPrimary" data-liquid-jelly className="shrink-0 px-2.5 py-0.5 text-caption2 font-bold tabular-nums">
      {label}
    </Chip>
  );
}
