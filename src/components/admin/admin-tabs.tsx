"use client";

import type { MouseEvent } from "react";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";

export interface AdminTabItem {
  label: string;
  value: string;
  count?: number;
  /** Butuh perhatian (mis. kiriman menunggu): lencana jumlah berwarna jingga. */
  alert?: boolean;
}

/**
 * Tab filter berbasis URL (?status=…) untuk seluruh daftar & pengaturan Admin:
 * memakai primitif terpusat `LiquidPillScrubber` (Pola Sarang Laba-Laba)
 * sekaligus menghormati guard `onSelect` (perubahan belum disimpan di Pengaturan).
 */
export function AdminTabs({
  basePath,
  param = "status",
  active,
  items,
  label = "Filter",
  floating = false,
  onSelect,
}: {
  basePath: string;
  param?: string;
  active: string;
  items: readonly AdminTabItem[];
  label?: string;
  /** Menempel di atas isi yang bergulir, jadi alasnya pekat supaya tulisannya tidak bertumpuk. */
  floating?: boolean;
  onSelect?: (value: string, href: string, event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  return (
    <LiquidPillScrubber
      scrollable
      size="md"
      role="navigation"
      ariaLabel={label}
      value={active}
      onOptionClick={
        onSelect
          ? (opt, event) => {
              if (opt.href) onSelect(opt.value, opt.href, event);
            }
          : undefined
      }
      options={items.map((item) => ({
        value: item.value,
        label: item.label,
        badge: item.count,
        badgeAlert: item.alert,
        href: `${basePath}?${param}=${encodeURIComponent(item.value)}`,
        scroll: false,
      }))}
      className="-mx-4 px-4 lg:mx-0 lg:px-0"
      trackClassName={floating ? "bg-surface/85! backdrop-blur-lg" : undefined}
    />
  );
}
