"use client";

import { useMemo } from "react";
import { isPlainLinkClick } from "@/components/motion/motion-link";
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
  onSelect,
  allLabel = "Semua Kategori",
  label = "Filter kategori",
}: {
  basePath: string;
  paramName: string;
  options: readonly string[];
  activeValue?: string;
  preserveQuery?: Record<string, string | undefined>;
  onSelect?: (value: string | undefined) => void;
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
        nextValue: undefined,
        href: buildQueryHref(basePath, {
          ...preserveQuery,
          [paramName]: undefined,
        }),
        active: !activeValue,
      },
      ...mergedOptions.map((option) => {
        const isActive =
          activeValue?.toLocaleLowerCase() === option.toLocaleLowerCase();
        const nextValue = isActive ? undefined : option;
        return {
          value: option,
          label: option,
          nextValue,
          href: buildQueryHref(basePath, {
            ...preserveQuery,
            [paramName]: nextValue,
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
      onOptionClick={
        onSelect
          ? (option, event) => {
              if (!isPlainLinkClick(event)) return;
              event.preventDefault();
              onSelect(entries.find((entry) => entry.value === option.value)?.nextValue);
            }
          : undefined
      }
      options={entries.map((entry) => ({
        value: entry.value,
        label: entry.label,
        href: entry.href,
      }))}
    />
  );
}
