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
  | "media"
  | "success"
  | "warning"
  | "danger"
  | "outline";

const CHIP: Record<ChipVariant, string> = {
  solid:
    "gloss border border-white/15 bg-foreground text-bg shadow-[inset_0_1px_0_rgb(255_255_255/0.25)]",
  soft: "border border-white/70 bg-white/66 text-muted shadow-[inset_0_1px_0_rgb(255_255_255/0.85)] dark:border-white/12 dark:bg-white/9 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  primary: "gloss bg-primary text-primary-foreground",
  softPrimary:
    "border border-primary/25 bg-primary/12 text-primary-readable shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:border-primary/30 dark:bg-primary/18 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  role: "border border-role/30 bg-role/14 text-role shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:bg-role/20 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  // Border kaca adaptif tema disediakan oleh .glass (jangan hardcode putih).
  glass: "glass text-foreground",
  // Badge kaca gelap bening di atas foto/video: selalu terbaca di Light & Dark.
  media: "media-badge",
  success:
    "border border-tone-green/28 bg-tone-green/12 text-tone-green-text shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:bg-tone-green/18 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  warning:
    "border border-tone-orange/32 bg-tone-orange/12 text-tone-orange-text shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:bg-tone-orange/18 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  danger:
    "border border-danger/30 bg-danger/12 text-danger shadow-[inset_0_1px_0_rgb(255_255_255/0.6)] dark:bg-danger/18 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  outline: "glass-pill-subtle text-foreground",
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
