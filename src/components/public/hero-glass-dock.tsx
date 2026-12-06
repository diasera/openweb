"use client";

import { ArrowUpRight } from "lucide-react";
import { MotionLink, blurDelay } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import type { HeroAction } from "./hero";

/**
 * Tombol aksi Hero bergaya editorial Apple iOS 26 (ringan tanpa filter SVG berat):
 * - Aksi utama: pil kaca putih jernih dengan tepi spekular halus.
 * - Aksi sekunder: pil Liquid Glass bening gelap transparan.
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
  return (
    <div
      style={blurDelay(delayMs)}
      className={cn(
        "motion-blur-in flex shrink-0 flex-wrap items-center gap-2",
        className,
      )}
    >
      {actions.map((action) => (
        <MotionLink
          key={action.href}
          href={action.href}
          data-liquid-interactive
          className={cn(
            "motion-pressable relative inline-flex h-8.5 items-center gap-1.5 overflow-hidden rounded-full px-3.5 text-xs font-semibold tracking-tight transition-colors sm:h-9.5 sm:px-4 sm:text-[13px]",
            action.primary
              ? "border border-white/75 bg-white/80 text-[#0b0d14] shadow-[0_0_0_0.5px_rgb(0_0_0/0.28),0_8px_22px_-6px_rgb(0_0_0/0.44),inset_0_1.5px_0_#fff] backdrop-blur-md hover:bg-white/92"
              : "border border-white/44 bg-black/26 text-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.32),0_8px_22px_-6px_rgb(0_0_0/0.38),inset_0_1.5px_0_rgb(255_255_255/0.58)] backdrop-blur-md hover:bg-black/38",
          )}
        >
          <span>{action.label}</span>
          <ArrowUpRight className="size-3.5 opacity-80" aria-hidden="true" />
        </MotionLink>
      ))}
    </div>
  );
}
