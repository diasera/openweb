import type { ComponentPropsWithRef, CSSProperties } from "react";
import { cn } from "@/lib/utils/cn";
import styles from "./pin.module.css";

/** Ukuran yang dibaca `.sized` di pin.module.css: rasio foto dan rasio panggungnya. */
export function photoSize({ ratio, stage }: { ratio: number; stage: number }): CSSProperties {
  return { "--ratio": ratio, "--stage": stage } as CSSProperties;
}

/** Kotak foto di panggung; dipakai panggung dan kerangka pemuatannya. */
export function PhotoFrame({ className, ...props }: ComponentPropsWithRef<"div">) {
  return <div className={cn(styles.photo, className)} {...props} />;
}
