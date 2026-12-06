"use client";

import { useRef } from "react";
import { ArrowUpRight } from "lucide-react";
import { MotionLink, blurDelay } from "@/components/motion";
import {
  LiquidGlassFilterSvg,
  useLiquidGlassFilter,
} from "@/components/ui/liquid-glass-surface";
import { cn } from "@/lib/utils/cn";
import type { HeroAction } from "./hero";

/**
 * Kapsul aksi Liquid Glass optik untuk Hero (desktop & mode tanpa foto):
 * membiaskan foto / panggung cahaya di baliknya secara nyata lewat Hukum Snell.
 */
export function HeroGlassActions({
  actions,
  delayMs = 0,
  className,
}: {
  actions: readonly HeroAction[];
  delayMs?: number;
  className?: string;
}) {
  const dockRef = useRef<HTMLDivElement>(null);
  const dockGlass = useLiquidGlassFilter(dockRef, {
    variant: "clear",
    fallbackRadius: 28,
  });

  return (
    <>
      <LiquidGlassFilterSvg
        filterId={dockGlass.filterId}
        maps={dockGlass.maps}
        variant={dockGlass.variant}
      />
      <div
        ref={dockRef}
        style={{ ...blurDelay(delayMs), ...dockGlass.filterStyle }}
        className={cn(
          "motion-blur-in inline-flex w-fit max-w-full shrink-0 flex-wrap items-center gap-1.5 self-start rounded-full border border-white/35 bg-white/12 p-1 shadow-[0_14px_34px_-8px_rgb(0_0_0/0.45),inset_0_1.5px_0_rgb(255_255_255/0.65),inset_0_-1px_1px_rgb(0_0_0/0.25)] backdrop-blur-md",
          className,
        )}
      >
        {actions.map((action) => (
          <MotionLink
            key={action.href}
            href={action.href}
            className={cn(
              "motion-pressable inline-flex h-9.5 items-center gap-1.5 rounded-full px-4 text-xs font-semibold tracking-tight transition-all sm:text-[13px]",
              action.primary
                ? "bg-white/92 text-[#0b0b0e] shadow-[inset_0_1px_0_#fff,0_4px_12px_-3px_rgb(0_0_0/0.3)] hover:bg-white"
                : "border border-white/32 bg-black/22 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.35)] hover:bg-black/38",
            )}
          >
            <span>{action.label}</span>
            <ArrowUpRight className="size-3.5 opacity-85" aria-hidden="true" />
          </MotionLink>
        ))}
      </div>
    </>
  );
}

/**
 * Dock kaca optik di bawah foto Hero khusus layar ponsel (<640px):
 * menjaga foto 100% bebas halangan wajah namun tetap berbahan Liquid Glass jernih
 * (bukan kotak putih solid datar).
 */
export function HeroPhotoGlassDeck({
  badge,
  title,
  subtitle,
  actions,
}: {
  badge?: string | null;
  title?: string | null;
  subtitle?: string | null;
  actions?: readonly HeroAction[];
}) {
  const deckRef = useRef<HTMLDivElement>(null);
  const deckGlass = useLiquidGlassFilter(deckRef, {
    variant: "clear",
    fallbackRadius: 24,
  });

  return (
    <>
      <LiquidGlassFilterSvg
        filterId={deckGlass.filterId}
        maps={deckGlass.maps}
        variant={deckGlass.variant}
      />
      <div
        ref={deckRef}
        style={deckGlass.filterStyle}
        className="glass-material relative z-[3] space-y-3 border-x-0 border-b-0 border-t border-white/55 px-4 py-3.5 dark:border-white/15 sm:hidden"
      >
        {(badge || title || subtitle) && (
          <div className="space-y-1">
            {badge && (
              <p className="text-primary-readable inline-flex items-center gap-1.5 text-caption2 font-bold tracking-wide">
                <span
                  className="bg-primary inline-block size-1.5 rounded-full"
                  aria-hidden="true"
                />
                {badge}
              </p>
            )}
            {title && (
              <p className="font-display text-title3 font-bold leading-snug tracking-tight text-foreground">
                {title}
              </p>
            )}
            {subtitle && (
              <p className="text-muted text-footnote leading-snug">{subtitle}</p>
            )}
          </div>
        )}

        {actions && actions.length > 0 && (
          <div className="grid grid-cols-2 gap-2">
            {actions.map((action) => (
              <MotionLink
                key={action.href}
                href={action.href}
                className={cn(
                  "motion-pressable inline-flex h-10 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-all",
                  action.primary
                    ? "gloss bg-primary text-primary-foreground"
                    : "glass-button text-foreground",
                )}
              >
                <span className="truncate">{action.label}</span>
                <ArrowUpRight
                  className="size-3.5 shrink-0 opacity-80"
                  aria-hidden="true"
                />
              </MotionLink>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
