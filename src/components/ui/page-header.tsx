import type { ReactNode } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Header halaman (h1) bersama publik & admin. Skala responsif dipadatkan di
 * mobile agar foto/konten utama langsung terlihat tanpa dorongan 40% layar,
 * sambil tetap tampil editorial di desktop.
 */
export function PageHeader({
  title,
  description,
  action,
  size = "default",
  className,
}: {
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  size?: "default" | "large";
  className?: string;
}) {
  const large = size === "large";
  return (
    <div
      className={cn(
        "flex items-center justify-between gap-3",
        large ? "mb-3.5 sm:mb-6 sm:items-end" : "mb-4 sm:mb-5",
        className,
      )}
    >
      <div className="min-w-0">
        <h1
          className={cn(
            "font-display font-bold tracking-tight text-balance",
            large
              ? "text-title2 sm:text-large-title lg:text-display"
              : "text-title3 sm:text-2xl",
          )}
        >
          {title}
        </h1>
        {description && (
          <p
            className={cn(
              "text-muted mt-0.5 line-clamp-2",
              large ? "text-footnote sm:mt-1 sm:text-subhead" : "text-xs sm:text-sm",
            )}
          >
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}
