import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

export type LiquidBannerTone = "info" | "success" | "warning" | "danger";

const TONE_CLASS: Record<LiquidBannerTone, string> = {
  info: "border-tone-blue/28 bg-tone-blue/10 text-tone-blue-text shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] dark:bg-tone-blue/14 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  success:
    "border-tone-green/28 bg-tone-green/10 text-tone-green-text shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] dark:bg-tone-green/14 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  warning:
    "border-tone-orange/32 bg-tone-orange/10 text-tone-orange-text shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] dark:bg-tone-orange/14 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  danger:
    "border-danger/30 bg-danger/10 text-danger shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] dark:bg-danger/15 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
};

/**
 * Banner status/alert Liquid Glass tunggal (Pola Sarang Laba-Laba) untuk
 * pesan galat form, peringatan konfigurasi admin, status notifikasi, dan filter aktif.
 */
export function LiquidBanner({
  tone = "info",
  icon,
  children,
  action,
  role,
  className,
}: {
  tone?: LiquidBannerTone;
  icon?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  role?: "alert" | "status";
  className?: string;
}) {
  return (
    <div
      role={role}
      className={cn(
        "relative flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-sm leading-relaxed",
        TONE_CLASS[tone],
        className,
      )}
    >
      {icon && <span className="mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0 flex-1">{children}</div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
