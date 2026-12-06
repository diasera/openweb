"use client";

import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { cn } from "@/lib/utils/cn";

/**
 * Segmented control iOS 26 Liquid Glass: pembungkus tipis di atas primitif
 * terpusat `LiquidPillScrubber` (Pola Sarang Laba-Laba) agar tetesan pop-out,
 * lensa pembesar, cubitan elastis 2D, dan keyboard roving tabindex 100% seragam.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label = "Filter",
  className,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  className?: string;
}) {
  return (
    <LiquidPillScrubber
      layout="equal"
      role="radiogroup"
      ariaLabel={label}
      value={value}
      onChange={onChange}
      options={options.map((opt) => ({
        value: opt.value,
        label: opt.label,
      }))}
      className={cn("w-full", className)}
    />
  );
}
