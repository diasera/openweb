"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { SPRING_LIQUID_PILL, SPRING_SHEET, triggerHaptic } from "@/components/motion";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import { cn } from "@/lib/utils/cn";

export interface MetaballOrbAction {
  id: string;
  label: string;
  icon: ReactNode;
  /** Posisi vektor relatif (px) dari pusat orb utama saat membelah cair. */
  dx: number;
  dy: number;
  onSelect: () => void;
}

/**
 * Kontainer Liquid Metaball Split & Merge terpusat (adaptasi Apple
 * `GlassEffectContainer` + `glassEffectID` untuk Web, Pola Sarang Laba-Laba).
 *
 * Memakai arsitektur dua lapis:
 * 1. Lapisan siluet kaca di belakang memakai filter SVG metaball (`feGaussianBlur`
 *    + `feColorMatrix` alpha threshold) sehingga leher cairan kaca benar-benar
 *    tertarik & membelah dari orb induk lalu menyatu lagi saat ditutup.
 * 2. Lapisan tombol `CrystalGlass` + ikon vektor di depan tetap 100% tajam
 *    tanpa pernah ikut kabur oleh filter gooey.
 */
export function LiquidMetaballMenu({
  open,
  onClose,
  actions,
  ariaLabel = "Menu cepat cair",
  className,
}: {
  open: boolean;
  onClose: () => void;
  actions: readonly MetaballOrbAction[];
  ariaLabel?: string;
  className?: string;
}) {
  const uid = useId().replace(/:/g, "");
  const filterId = `liquid-metaball-${uid}`;
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || containerRef.current?.contains(target)) return;
      onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [onClose, open]);

  return (
    <div
      ref={containerRef}
      className={cn("pointer-events-none absolute inset-0 overflow-visible", className)}
    >
      {/* Definisi filter SVG Metaball tersembunyi (0 layout footprint) */}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute h-0 w-0 overflow-hidden"
        focusable="false"
      >
        <defs>
          <filter id={filterId} colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation="8" result="blur" />
            <feColorMatrix
              in="blur"
              mode="matrix"
              values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 22 -9"
              result="goo"
            />
          </filter>
        </defs>
      </svg>

      {/* Lapisan 1: jembatan metaball cair (terlihat saat membelah & menyatu, lalu bening total saat mapan) */}
      <AnimatePresence>
        {open && (
          <m.div
            key="metaball-bridge"
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.78, 0] }}
            exit={{ opacity: [0, 0.62, 0] }}
            transition={{ duration: 0.44, times: [0, 0.34, 1], ease: "easeOut" }}
            style={{ filter: `url(#${filterId})` }}
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            {/* Jangkar induk di pusat orb */}
            <span className="absolute size-12 rounded-full bg-white/60 dark:bg-sky-200/35" />
            {actions.map((action, idx) => (
              <m.span
                key={`blob-${action.id}`}
                initial={{ x: 0, y: 0, scale: 0.55 }}
                animate={{ x: action.dx, y: action.dy, scale: 1 }}
                exit={{ x: 0, y: 0, scale: 0.45 }}
                transition={{
                  ...SPRING_LIQUID_PILL,
                  delay: idx * 0.028,
                }}
                className="absolute size-11 rounded-full bg-white/60 dark:bg-sky-200/35"
              />
            ))}
          </m.div>
        )}
      </AnimatePresence>

      {/* Lapisan 2: tombol CrystalGlass tajam mengorbit keluar dari orb induk */}
      <AnimatePresence>
        {open && (
          <div
            role="menu"
            aria-label={ariaLabel}
            className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-visible"
          >
            {actions.map((action, idx) => (
              <m.div
                key={action.id}
                initial={{ x: 0, y: 0, scale: 0.35, opacity: 0 }}
                animate={{ x: action.dx, y: action.dy, scale: 1, opacity: 1 }}
                exit={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                transition={{
                  ...SPRING_SHEET,
                  delay: idx * 0.032,
                }}
                className="pointer-events-auto absolute"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    triggerHaptic("tap");
                    onClose();
                    action.onSelect();
                  }}
                  aria-label={action.label}
                  title={action.label}
                  data-metaball-action={action.id}
                  className="group relative grid size-11.5 place-items-center rounded-full text-foreground shadow-lg outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <CrystalGlass
                    aria-hidden="true"
                    fill
                    clarity="sheet"
                    bezel={16}
                    thickness={10}
                    className="pointer-events-none z-0 rounded-full"
                  />
                  <span className="relative z-10 transition-transform duration-200 group-hover:scale-110 group-hover:text-primary-readable">
                    {action.icon}
                  </span>
                  <span
                    aria-hidden="true"
                    className="glass-pill-subtle pointer-events-none absolute right-full mr-2 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[0.7rem] font-semibold opacity-0 shadow-sm transition-opacity duration-150 group-hover:opacity-100 group-focus-visible:opacity-100"
                  >
                    {action.label}
                  </span>
                </button>
              </m.div>
            ))}
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
