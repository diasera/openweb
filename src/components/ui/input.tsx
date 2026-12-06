import type { ComponentPropsWithRef } from "react";
import { cn } from "@/lib/utils/cn";

/**
 * Permukaan + indikator fokus field iOS, satu sumber untuk Input, Textarea,
 * Select, SearchInput, dan composer. `within` untuk pembungkus yang berisi
 * <input> tanpa outline sendiri, agar fokus keyboard tetap terlihat.
 */
export function fieldClass(
  focus: "self" | "within" = "self",
  className?: string,
) {
  return cn(
    "border border-white/75 bg-white/72 shadow-[inset_0_1.5px_3px_rgb(16_24_48/0.06),0_1px_0_rgb(255_255_255/0.85)] transition-[border-color,background-color,box-shadow] duration-200 dark:border-white/14 dark:bg-white/7 dark:shadow-[inset_0_1.5px_4px_rgb(0_0_0/0.36),0_1px_0_rgb(255_255_255/0.07)]",
    focus === "self"
      ? "focus:border-primary/70 focus:bg-white/92 focus:shadow-[inset_0_1px_0_rgb(255_255_255/0.95),0_0_0_3px_rgb(var(--primary)/0.16)] dark:focus:border-primary/75 dark:focus:bg-white/12 dark:focus:shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_3px_rgb(var(--primary)/0.22)]"
      : "focus-within:border-primary/70 focus-within:bg-white/92 focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.95),0_0_0_3px_rgb(var(--primary)/0.16)] dark:focus-within:border-primary/75 dark:focus-within:bg-white/12 dark:focus-within:shadow-[inset_0_1px_0_rgb(255_255_255/0.16),0_0_0_3px_rgb(var(--primary)/0.22)]",
    className,
  );
}

/** Input teks bergaya iOS. 16px di ponsel agar iOS Safari tidak auto-zoom. */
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
