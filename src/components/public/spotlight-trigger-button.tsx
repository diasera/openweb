"use client";

import { Search } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Tombol pemicu Spotlight Dynamic Island (⌘K) untuk halaman 404 & bantuan navigasi. */
export function SpotlightTriggerButton({
  label = "Cari di situs",
}: {
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={() => {
        window.dispatchEvent(
          new KeyboardEvent("keydown", { key: "k", ctrlKey: true, bubbles: true }),
        );
      }}
      className={buttonClass({ variant: "secondary" })}
    >
      <Search className="size-4" aria-hidden="true" />
      {label}
    </button>
  );
}
