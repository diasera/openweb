"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { cn } from "@/lib/utils/cn";

interface ShardSpec {
  id: number;
  left: string;
  top: string;
  w: number;
  h: number;
  rot: number;
  depth: number;
  hue: number;
  clip: string;
}

/** 14 pecahan kaca geometris tetap (deterministik untuk SSR/hydration bersih). */
const SHARDS: readonly ShardSpec[] = [
  { id: 0, left: "8%", top: "18%", w: 34, h: 16, rot: -16, depth: 1.4, hue: 195, clip: "polygon(0 25%, 100% 0, 82% 100%, 10% 80%)" },
  { id: 1, left: "22%", top: "6%", w: 22, h: 24, rot: 14, depth: 0.9, hue: 285, clip: "polygon(20% 0, 100% 30%, 72% 100%, 0 70%)" },
  { id: 2, left: "36%", top: "74%", w: 38, h: 14, rot: -9, depth: 1.7, hue: 335, clip: "polygon(0 40%, 92% 0, 100% 100%, 18% 88%)" },
  { id: 3, left: "50%", top: "10%", w: 28, h: 18, rot: 18, depth: 1.2, hue: 170, clip: "polygon(12% 0, 100% 18%, 85% 100%, 0 72%)" },
  { id: 4, left: "66%", top: "70%", w: 30, h: 18, rot: 11, depth: 1.5, hue: 48, clip: "polygon(0 20%, 88% 0, 100% 90%, 16% 100%)" },
  { id: 5, left: "78%", top: "16%", w: 36, h: 15, rot: -14, depth: 1.8, hue: 215, clip: "polygon(8% 0, 100% 35%, 86% 100%, 0 65%)" },
  { id: 6, left: "14%", top: "68%", w: 26, h: 20, rot: 17, depth: 1.1, hue: 305, clip: "polygon(0 10%, 94% 25%, 74% 100%, 14% 85%)" },
  { id: 7, left: "84%", top: "62%", w: 24, h: 22, rot: -12, depth: 1.3, hue: 155, clip: "polygon(16% 0, 100% 20%, 78% 100%, 0 78%)" },
  { id: 8, left: "29%", top: "36%", w: 20, h: 12, rot: -18, depth: 2.0, hue: 260, clip: "polygon(0 30%, 100% 0, 90% 100%, 10% 80%)" },
  { id: 9, left: "62%", top: "32%", w: 24, h: 13, rot: 15, depth: 1.9, hue: 15, clip: "polygon(10% 0, 100% 24%, 84% 100%, 0 74%)" },
  { id: 10, left: "44%", top: "82%", w: 18, h: 14, rot: 8, depth: 0.8, hue: 185, clip: "polygon(0 20%, 95% 0, 82% 100%, 12% 90%)" },
  { id: 11, left: "72%", top: "48%", w: 22, h: 11, rot: -15, depth: 1.6, hue: 325, clip: "polygon(14% 0, 100% 30%, 80% 100%, 0 70%)" },
  { id: 12, left: "18%", top: "44%", w: 18, h: 11, rot: 12, depth: 1.5, hue: 205, clip: "polygon(0 28%, 92% 0, 100% 85%, 16% 100%)" },
  { id: 13, left: "54%", top: "54%", w: 20, h: 10, rot: -11, depth: 2.1, hue: 295, clip: "polygon(10% 0, 100% 18%, 88% 100%, 0 78%)" },
];

/**
 * Tipografi display prismatik ringan (adaptasi konsep Iridescent Shattered Type
 * tanpa Three.js): teks pendek 3–4 karakter berbevel 3D berlapis dengan kilau
 * thin-film iridescence dan 14 pecahan kaca multi-kedalaman yang drifting halus
 * di atas spatial-grid 6%. Sepenuhnya aksesibel dan diam saat reduced-motion.
 */
export function PrismaticDisplay({
  text,
  label,
  size = "lg",
  className,
}: {
  text: string;
  label?: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [pointer, setPointer] = useState({ x: 0, y: 0, active: false });

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = hostRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    setPointer({
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
      active: true,
    });
  }

  function handlePointerLeave() {
    setPointer({ x: 0, y: 0, active: false });
  }

  const angle = Math.round(118 + pointer.x * 38 + pointer.y * 16);
  const tiltStyle: CSSProperties = {
    transform: `perspective(820px) rotateX(${(-pointer.y * 7).toFixed(2)}deg) rotateY(${(pointer.x * 9).toFixed(2)}deg)`,
    transition: pointer.active
      ? "transform 140ms ease-out"
      : "transform 480ms cubic-bezier(0.16, 1, 0.3, 1)",
  };

  return (
    <div
      ref={hostRef}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(
        "spatial-grid border-border/60 relative isolate flex items-center justify-center overflow-hidden rounded-3xl border px-6 py-8 select-none",
        className,
      )}
    >
      {/* Cahaya lingkungan lembut agar iridescence memiliki pantulan di dark & light mode */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at ${50 + pointer.x * 24}% ${46 + pointer.y * 22}%, rgb(var(--primary) / 0.18), rgb(var(--accent) / 0.1) 38%, transparent 70%)`,
        }}
      />

      {/* Pecahan kaca mengambang dengan pengali kedalaman berbeda per kepingan */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {SHARDS.map((shard) => {
          const dx = pointer.x * 16 * shard.depth;
          const dy = pointer.y * 12 * shard.depth;
          const dr = shard.rot + pointer.x * 12 * shard.depth;
          return (
            <span
              key={shard.id}
              className="motion-reduce:transform-none! absolute block backdrop-blur-[2px]"
              style={{
                left: shard.left,
                top: shard.top,
                width: shard.w,
                height: shard.h,
                clipPath: shard.clip,
                background: `linear-gradient(${angle + shard.hue}deg, hsl(${shard.hue} 92% 72% / 0.34), rgb(255 255 255 / 0.45) 48%, hsl(${(shard.hue + 95) % 360} 88% 68% / 0.28))`,
                border: "1px solid rgb(255 255 255 / 0.32)",
                transform: `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) rotate(${dr.toFixed(1)}deg)`,
                transition: pointer.active
                  ? "transform 160ms ease-out"
                  : "transform 560ms cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            />
          );
        })}
      </div>

      {/* Lapisan ekstrusi 3D + bevel prismatik */}
      <div
        style={tiltStyle}
        className="motion-reduce:transform-none! relative z-10 inline-grid place-items-center"
      >
        {/* Kedalaman ekstrusi (bayangan berlapis) */}
        <span
          aria-hidden="true"
          className={cn(
            "font-display pointer-events-none col-start-1 row-start-1 font-extrabold leading-none tracking-tight text-foreground/14",
            size === "lg" ? "text-7xl sm:text-8xl" : "text-5xl sm:text-6xl",
          )}
          style={{
            transform: `translate3d(${(-pointer.x * 4 + 3).toFixed(1)}px, ${(-pointer.y * 4 + 4).toFixed(1)}px, 0)`,
          }}
        >
          {text}
        </span>

        {/* Permukaan bevel spektrum thin-film */}
        <span
          aria-hidden={Boolean(label)}
          className={cn(
            "font-display relative col-start-1 row-start-1 bg-clip-text font-extrabold leading-none tracking-tight text-transparent forced-colors:bg-none forced-colors:text-[CanvasText]",
            size === "lg" ? "text-7xl sm:text-8xl" : "text-5xl sm:text-6xl",
          )}
          style={{
            backgroundImage: `linear-gradient(${angle}deg, rgb(var(--primary)) 0%, #38bdf8 26%, #f472b6 50%, #facc15 74%, rgb(var(--accent)) 100%)`,
            filter: "drop-shadow(0 6px 18px rgb(var(--primary) / 0.24))",
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
}
