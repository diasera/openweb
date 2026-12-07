"use client";

import * as m from "motion/react-m";
import { cn } from "@/lib/utils/cn";
import { SPRING_LIQUID_PILL } from "./springs";

/**
 * Indikator pil bersama berbasis Motion `layoutId` (Pola Sarang Laba-Laba).
 * Memakai kalibrasi pegas optik optik modern Presisi (`SPRING_LIQUID_PILL`) agar
 * setiap perpindahan tab, filter galeri, Spotlight, dan Anatomy terasa seragam.
 */
export function LayoutPill({
  layoutId,
  className,
}: {
  layoutId: string;
  className?: string;
}) {
  return (
    <m.span
      layoutId={layoutId}
      aria-hidden="true"
      transition={SPRING_LIQUID_PILL}
      className={cn(
        "liquid-pill-thumb pointer-events-none absolute inset-0 -z-0 rounded-full",
        className,
      )}
    />
  );
}
