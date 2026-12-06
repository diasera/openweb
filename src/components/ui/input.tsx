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
    "border border-white/65 bg-white/44 shadow-[inset_0_1.5px_3px_rgb(16_24_48/0.06),0_1px_0_rgb(255_255_255/0.7)] backdrop-blur-md transition dark:border-white/14 dark:bg-white/7 dark:shadow-[inset_0_1.5px_4px_rgb(0_0_0/0.35),0_1px_0_rgb(255_255_255/0.06)]",
    focus === "self"
      ? "focus:border-primary focus:bg-white/75 focus:ring-2 focus:ring-primary/25 dark:focus:bg-white/12"
      : "focus-within:border-primary focus-within:bg-white/75 focus-within:ring-2 focus-within:ring-primary/25 dark:focus-within:bg-white/12",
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
