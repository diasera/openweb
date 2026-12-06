"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { LazyPrismaticStage3D } from "@/components/3d/lazy-3d";
import { cn } from "@/lib/utils/cn";

/**
 * Tipografi display prismatik 3D nyata (Pillar 5):
 * Menggabungkan panggung prisma oktahedral kaca + 10 pecahan tetrahedron 3D
 * interaktif (`PrismaticStage3D`, dapat diputar dengan inersia) di balik angka
 * display ber-bevel tipis (404, Tahun Kilas Balik, & Story Deck).
 * Sepenuhnya aksesibel dan merender 1 frame kristal diam saat `reduced-motion`.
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
        "glass-card relative isolate flex items-center justify-center overflow-hidden rounded-3xl px-6 select-none",
        size === "lg" ? "min-h-44 py-9" : "min-h-32 py-6",
        className,
      )}
    >
      {/* Cahaya lingkungan lembut agar prisma 3D memantul jernih di mode Terang & Gelap */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at ${50 + pointer.x * 24}% ${46 + pointer.y * 22}%, rgb(var(--primary) / 0.16), rgb(var(--accent) / 0.08) 40%, transparent 72%)`,
        }}
      />

      {/* Panggung Prisma & Pecahan Kaca 3D WebGL2 interaktif (seret untuk memutar) */}
      <LazyPrismaticStage3D
        compact={size === "md"}
        className="absolute inset-0 z-0"
      />

      {/* Lapisan ekstrusi 3D + bevel prismatik di atas panggung kristal */}
      <div
        style={tiltStyle}
        className="motion-reduce:transform-none! pointer-events-none relative z-10 inline-grid place-items-center"
      >
        <span
          aria-hidden="true"
          className={cn(
            "font-display pointer-events-none col-start-1 row-start-1 font-extrabold leading-none tracking-tight text-foreground/18",
            size === "lg" ? "text-7xl sm:text-8xl" : "text-5xl sm:text-6xl",
          )}
          style={{
            transform: `translate3d(${(-pointer.x * 4 + 3).toFixed(1)}px, ${(-pointer.y * 4 + 4).toFixed(1)}px, 0)`,
          }}
        >
          {text}
        </span>

        <span
          aria-hidden={Boolean(label)}
          className={cn(
            "font-display relative col-start-1 row-start-1 bg-clip-text font-extrabold leading-none tracking-tight text-transparent forced-colors:bg-none forced-colors:text-[CanvasText]",
            size === "lg" ? "text-7xl sm:text-8xl" : "text-5xl sm:text-6xl",
          )}
          style={{
            backgroundImage: `linear-gradient(${angle}deg, rgb(var(--primary)) 0%, #38bdf8 26%, #f472b6 50%, #facc15 74%, rgb(var(--accent)) 100%)`,
            filter: "drop-shadow(0 8px 22px rgb(var(--primary) / 0.28))",
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
}
