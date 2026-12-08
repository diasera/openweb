import type { ReactNode } from "react";
import {
  HairlineFigure,
  type HairlineKind,
} from "@/components/illustrations/hairline";
import { cn } from "@/lib/utils/cn";

/**
 * Placeholder saat data kosong, meniru ContentUnavailableView antarmuka modern:
 * mendukung ilustrasi isometrik tipis Hairline (7 varian ruang) maupun plat
 * ikon mengambang berlatar permukaan berkontras tinggi.
 */
export function EmptyState({
  icon,
  illustration,
  title,
  description,
  action,
  className,
}: {
  icon?: ReactNode;
  illustration?: HairlineKind;
  title: string;
  description?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center px-6 py-10 text-center",
        className,
      )}
    >
      {illustration ? (
        <div className="mb-3">
          <HairlineFigure kind={illustration} size={156} />
        </div>
      ) : (
        icon && (
          <div aria-hidden="true" className="relative mb-4 grid size-32 place-items-center">
            <span
              className="absolute size-28 rounded-full"
              style={{
                backgroundImage:
                  "radial-gradient(circle, rgb(var(--primary) / 0.14) 0%, transparent 70%)",
              }}
            />
            <span className="border-primary/12 absolute size-24 rounded-[2rem] border" />
            <span className="border-primary/6 absolute inset-0 rounded-[2.5rem] border" />
            <div className="motion-float glass-card text-primary-readable relative grid size-18 place-items-center rounded-3xl">
              {icon}
            </div>
          </div>
        )
      )}
      <p className="font-display text-title3 font-semibold">{title}</p>
      {description && (
        <p className="text-muted mt-1.5 max-w-xs text-subhead text-balance">{description}</p>
      )}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
