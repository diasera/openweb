"use client";

import dynamic from "next/dynamic";

const DynamicLiquidGlassLens = dynamic(
  () => import("./liquid-glass-lens").then((mod) => mod.LiquidGlassLens),
  { ssr: false },
);

/** Lazy wrapper WebGL2 Liquid Glass untuk Hero tanpa foto (0 KB saat ada foto). */
export function LazyLiquidGlassLens({ className }: { className?: string }) {
  return <DynamicLiquidGlassLens className={className} />;
}
