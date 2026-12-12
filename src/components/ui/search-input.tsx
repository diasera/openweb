"use client";

import { useId } from "react";
import { Search, X } from "lucide-react";
import { fieldClass } from "@/components/ui/input";

/** Input pencarian Liquid Glass reusable dengan tombol hapus kaca dan id/name aksesibel. */
export function SearchInput({
  value,
  onChange,
  placeholder = "Cari…",
  label,
  name = "search",
  maxLength,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  name?: string;
  maxLength?: number;
}) {
  const inputId = useId();
  return (
    <div
      data-liquid-interactive
      className={fieldClass("within", "flex h-11 items-center gap-2 rounded-full pl-4 pr-2")}
    >
      <Search className="text-muted size-4.5 shrink-0" aria-hidden="true" />
      <input
        id={inputId}
        name={name}
        maxLength={maxLength}
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label ?? placeholder}
        placeholder={placeholder}
        className="placeholder:text-muted w-full bg-transparent text-base outline-hidden sm:text-subhead"
      />
      {value.length > 0 && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Hapus pencarian"
          className="motion-pressable glass-pill-subtle text-muted hover:text-foreground grid size-7 shrink-0 place-items-center rounded-full"
        >
          <X className="size-3.5" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
