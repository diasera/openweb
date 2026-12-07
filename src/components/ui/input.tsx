import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Permukaan + indikator fokus field Crystal Liquid Glass cekung bening — satu
 * sumber untuk Input, Textarea, Select, SearchInput, dan composer.
 */
export function fieldClass(
  focus: "self" | "within" = "self",
  className?: string,
) {
  return cn(
    "glass-field",
    focus === "self"
      ? "focus:border-primary/70 focus:bg-white/28 focus:shadow-[inset_0_1px_0_rgb(255_255_255/0.92),0_0_0_3px_rgb(var(--primary)/0.16)] dark:focus:border-primary/75 dark:focus:bg-white/10 dark:focus:shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_3px_rgb(var(--primary)/0.22)]"
      : "focus-within:border-primary/70 focus-within:bg-white/28 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.92),0_0_0_3px_rgb(var(--primary)/0.16)] dark:focus-within:border-primary/75 dark:focus-within:bg-white/10 dark:focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_3px_rgb(var(--primary)/0.22)]",
    className,
  );
}

/** Input teks bergaya modern. 16px di ponsel agar browser seluler tidak auto-zoom. */
export function Input({ className, ...props }: ComponentPropsWithRef<"input">) {
  return (
    <input
      className={fieldClass(
        "self",
        cn(
          "h-11 w-full rounded-2xl px-4 text-base outline-hidden placeholder:text-muted sm:text-subhead",
          className,
        ),
      )}
      {...props}
    />
  );
}
