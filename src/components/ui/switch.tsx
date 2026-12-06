"use client";

import { Switch as LiquidGlassSwitch } from "@onlymoein/liquidglass";

/**
 * Toggle iOS 27 Liquid Glass terpusat berbasis `@onlymoein/liquidglass` (Pola Sarang Laba-Laba):
 * - Mendukung tap, klik, keyboard, dan geser jari/kursor kontinu dengan fisika pegas + jeli.
 * - Knop mengangkat menjadi lensa kaca bening yang membiaskan jalur warna di baliknya
 *   secara optik lewat Web Worker.
 */
export function Switch({
  checked,
  onChange,
  disabled,
  label,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) {
  return (
    <LiquidGlassSwitch
      aria-label={label}
      checked={checked}
      onCheckedChange={onChange}
      disabled={disabled}
      className="shrink-0"
    />
  );
}
