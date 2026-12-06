import { ChevronLeft, ChevronRight } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { buildQueryHref } from "@/lib/utils/url";

/** Jendela nomor halaman ringkas: 1 … (current-1) current (current+1) … last. */
function pageWindow(current: number, total: number): number[] {
  const pages = new Set<number>([1, total, current - 1, current, current + 1]);
  return [...pages]
    .filter((page) => page >= 1 && page <= total)
    .sort((a, b) => a - b);
}

function pageHref(
  basePath: string,
  page: number,
  query: Record<string, string | undefined>,
): string {
  return buildQueryHref(basePath, {
    ...query,
    page: page > 1 ? String(page) : undefined,
  });
}

/**
 * Navigasi halaman Liquid Glass server-rendered (ramah SEO/ISR) — mendukung
 * klik maupun geser jari melintasi nomor halaman lewat `LiquidPillScrubber`.
 */
export function Pagination({
  basePath,
  current,
  total,
  query = {},
}: {
  basePath: string;
  current: number;
  total: number;
  query?: Record<string, string | undefined>;
}) {
  if (total <= 1) return null;

  const pages = pageWindow(current, total);

  return (
    <div className="mt-7 flex items-center justify-center gap-2">
      {current > 1 ? (
        <MotionLink
          href={pageHref(basePath, current - 1, query)}
          aria-label="Halaman sebelumnya"
          className="motion-pressable glass-button text-muted hover:text-foreground grid size-10 shrink-0 place-items-center rounded-full transition-colors"
        >
          <ChevronLeft className="size-4.5" aria-hidden="true" />
        </MotionLink>
      ) : (
        <span
          aria-hidden="true"
          className="glass-pill-subtle text-muted/35 grid size-10 shrink-0 place-items-center rounded-full"
        >
          <ChevronLeft className="size-4.5" />
        </span>
      )}

      <LiquidPillScrubber
        size="sm"
        role="navigation"
        ariaLabel="Navigasi halaman"
        value={String(current)}
        options={pages.map((page, index) => {
          const prev = index > 0 ? pages[index - 1]! : 0;
          const hasGap = index > 0 && page - prev > 1;
          return {
            value: String(page),
            ariaLabel: `Halaman ${page}`,
            label: (
              <span className="tabular-nums">
                {hasGap ? `… ${page}` : page}
              </span>
            ),
            href: pageHref(basePath, page, query),
          };
        })}
      />

      {current < total ? (
        <MotionLink
          href={pageHref(basePath, current + 1, query)}
          aria-label="Halaman berikutnya"
          className="motion-pressable glass-button text-muted hover:text-foreground grid size-10 shrink-0 place-items-center rounded-full transition-colors"
        >
          <ChevronRight className="size-4.5" aria-hidden="true" />
        </MotionLink>
      ) : (
        <span
          aria-hidden="true"
          className="glass-pill-subtle text-muted/35 grid size-10 shrink-0 place-items-center rounded-full"
        >
          <ChevronRight className="size-4.5" />
        </span>
      )}
    </div>
  );
}
