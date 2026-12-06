"use client";

import { useMemo } from "react";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { buildQueryHref } from "@/lib/utils/url";

/**
 * Baris filter kategori berbasis query URL yang meminjam langsung primitif
 * terpusat `LiquidPillScrubber` (Pola Sarang Laba-Laba) untuk `/galeri` dan `/blog`.
 */
export function FilterChips({
  basePath,
  paramName,
  options,
  activeValue,
  preserveQuery = {},
  allLabel = "Semua Kategori",
  label = "Filter kategori",
}: {
  basePath: string;
  paramName: string;
  options: readonly string[];
  activeValue?: string;
  preserveQuery?: Record<string, string | undefined>;
  allLabel?: string;
  label?: string;
}) {
  const entries = useMemo(() => {
    const mergedOptions =
      activeValue &&
      !options.some(
        (item) => item.toLocaleLowerCase() === activeValue.toLocaleLowerCase(),
      )
        ? [activeValue, ...options]
        : options;

    if (mergedOptions.length === 0) return [];

    return [
      {
        value: "__all__",
        label: allLabel,
        href: buildQueryHref(basePath, {
          ...preserveQuery,
          [paramName]: undefined,
        }),
        active: !activeValue,
      },
      ...mergedOptions.map((option) => {
        const isActive =
          activeValue?.toLocaleLowerCase() === option.toLocaleLowerCase();
        return {
          value: option,
          label: option,
          href: buildQueryHref(basePath, {
            ...preserveQuery,
            [paramName]: isActive ? undefined : option,
          }),
          active: isActive,
        };
      }),
    ];
  }, [activeValue, allLabel, basePath, options, paramName, preserveQuery]);

  if (entries.length === 0) return null;

  const activeKey = entries.find((entry) => entry.active)?.value ?? "__all__";

  return (
    <LiquidPillScrubber
      scrollable
      size="sm"
      role="navigation"
      ariaLabel={label}
      value={activeKey}
      options={entries.map((entry) => ({
        value: entry.value,
        label: entry.label,
        href: entry.href,
      }))}
    />
  );
}
