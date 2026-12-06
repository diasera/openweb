import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Chip / pill — dipakai untuk filter, tag jabatan, status ("Pinned"), dsb.
 * Varian sesuai Style Guide Figma (Aktif/Filter/Ketua/Pinned/Kaca).
 */
type ChipVariant =
  | "solid"
  | "soft"
  | "primary"
  | "softPrimary"
  | "role"
  | "glass"
  | "outline";

const CHIP: Record<ChipVariant, string> = {
  solid: "bg-foreground text-bg",
  soft: "border border-white/70 bg-white/66 text-muted shadow-[inset_0_1px_0_rgb(255_255_255/0.85)] dark:border-white/12 dark:bg-white/9 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  primary: "gloss bg-primary text-primary-foreground",
  softPrimary:
    "border border-primary/25 bg-primary/12 text-primary-readable shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:border-primary/30 dark:bg-primary/18 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  role: "bg-role/15 text-role border border-role/28",
  // Border kaca adaptif tema disediakan oleh .glass (jangan hardcode putih).
  glass: "glass text-foreground",
  outline: "glass-button text-foreground",
};

export interface ChipProps extends ComponentPropsWithRef<"span"> {
  variant?: ChipVariant;
}

export function Chip({ className, variant = "soft", ...props }: ChipProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-medium",
        CHIP[variant],
        className,
      )}
      {...props}
    />
  );
}
