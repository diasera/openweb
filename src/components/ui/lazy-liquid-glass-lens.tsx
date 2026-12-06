"use client";

import dynamic from "next/dynamic";

const DynamicLiquidGlassLens = dynamic(
  () => import("./liquid-glass-lens").then((mod) => mod.LiquidGlassLens),
  { ssr: false },
);

/** Lazy wrapper WebGL2 Liquid Glass interaktif untuk Hero (foto maupun tanpa foto). */
export function LazyLiquidGlassLens({
  imageUrl,
  hoverOnly = false,
  className,
}: {
  imageUrl?: string | null;
  hoverOnly?: boolean;
  className?: string;
}) {
  return (
    <DynamicLiquidGlassLens
      imageUrl={imageUrl}
      hoverOnly={hoverOnly}
      className={className}
    />
  );
}
