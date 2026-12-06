import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Bingkai pratinjau ponsel 9:16 terpusat (100% original MIT, Pola Sarang
 * Laba-Laba). Dipakai ulang pada pratinjau Story Card Studio, pratinjau Hero
 * mobile Admin Beranda, dan pratinjau Notifikasi Push.
 */
export function PhonePreviewFrame({
  children,
  label,
  aspect = "story",
  className,
}: {
  children: ReactNode;
  label?: string;
  /** "story" = rasio penuh 9:16 (Kartu Story), "auto" = tinggi mengikuti konten. */
  aspect?: "story" | "auto";
  className?: string;
}) {
  return (
    <figure className={cn("mx-auto w-full max-w-[18rem]", className)}>
      <div className="border-foreground/18 bg-[#121216] relative overflow-hidden rounded-[2.4rem] border-[6px] p-1.5 shadow-2xl ring-1 ring-black/15 dark:border-white/18">
        {/* Bezel layar dalam */}
        <div
          className={cn(
            "bg-bg relative overflow-hidden rounded-[1.85rem]",
            aspect === "story" && "aspect-9/16",
          )}
        >
          {/* Pil Dynamic Island dekoratif */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-2 z-20 flex h-4.5 w-20 -translate-x-1/2 items-center justify-end rounded-full bg-black/90 px-2 shadow-xs ring-1 ring-white/10"
          >
            <span className="size-1.5 rounded-full bg-[#1f2937] ring-1 ring-white/20" />
          </div>

          <div className="relative size-full">{children}</div>

          {/* Indikator home bar bawah */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1.5 left-1/2 z-20 h-1 w-24 -translate-x-1/2 rounded-full bg-white/45 mix-blend-difference"
          />
        </div>
      </div>
      {label && (
        <figcaption className="text-muted mt-2 text-center text-caption2 font-medium">
          {label}
        </figcaption>
      )}
    </figure>
  );
}
