import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Kartu permukaan Crystal Liquid Glass bening (Pola Sarang Laba-Laba) — dipakai
 * seluruh kartu konten: anggota, pesan, artikel, media, statistik, admin, dsb.
 *
 * - flat: kaca bening tipis tanpa nested backdrop-filter (untuk sub-kartu di dalam kartu).
 * - elevated (default): panel kaca arsitektural bening tembus pandang (`.glass-card`).
 * - interactive: elevated + tilt 3D mengikuti kursor, kilau Fresnel, dan cubit tekan.
 */
type Variant = "flat" | "elevated" | "interactive";

const VARIANTS: Record<Variant, string> = {
  flat: "glass-card-flat relative",
  elevated: "glass-card relative",
  interactive: "motion-card glass-card relative active:shadow-soft",
};

export interface CardProps extends ComponentPropsWithRef<"div"> {
  variant?: Variant;
}

/** Kelas Card sebagai string — dipakai elemen yang harus jadi <Link>/<button>, bukan <div>. */
export function cardClass(variant: Variant = "elevated", className?: string) {
  return cn("rounded-card", VARIANTS[variant], className);
}

export function Card({ className, variant = "elevated", ...props }: CardProps) {
  return <div className={cardClass(variant, className)} {...props} />;
}
