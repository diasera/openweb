"use client";

import * as m from "motion/react-m";
import { cn } from "@/lib/utils/cn";
import { SPRING_SNAPPY } from "./springs";

/**
 * Indikator pil bersama berbasis Motion `layoutId` (Pola Sarang Laba-Laba).
 * Dipakai Segmented control, filter galeri, tab profil, Spotlight filter, dan
 * pemilih tahun Kilas Balik agar perpindahan tab terasa kontinu tanpa mengukur DOM manual.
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
      transition={SPRING_SNAPPY}
      className={cn(
        "bg-surface pointer-events-none absolute inset-0 -z-0 rounded-full shadow-xs",
        className,
      )}
    />
  );
}
