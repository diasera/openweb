"use client";

import dynamic from "next/dynamic";

const DynamicLiquidGlassLens = dynamic(
  () => import("./liquid-glass-lens").then((mod) => mod.LiquidGlassLens),
  { ssr: false },
);

/** Lazy wrapper WebGL2 Liquid Glass interaktif untuk Hero (foto maupun tanpa foto). */
export function LazyLiquidGlassLens({
  imageUrl,
  className,
}: {
  imageUrl?: string | null;
  className?: string;
}) {
  return <DynamicLiquidGlassLens imageUrl={imageUrl} className={className} />;
}
