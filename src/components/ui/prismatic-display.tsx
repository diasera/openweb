"use client";

import { useEffect, useRef, type PointerEvent } from "react";
import { LazyPrismaticStage3D } from "@/components/3d/lazy-3d";
import { cn } from "@/lib/utils/cn";

/**
 * Tipografi display prismatik 3D nyata (Pillar 5):
 * Menggabungkan panggung prisma oktahedral kaca + 10 pecahan tetrahedron 3D
 * interaktif (`PrismaticStage3D`, dapat diputar dengan inersia) di balik angka
 * display ber-bevel tipis (404, Tahun Kilas Balik, & Story Deck).
 * Seluruh tilt pointer memakai variabel CSS langsung via 1 RAF (0 React re-render).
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
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef(0);
  const nextRef = useRef<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });

  useEffect(() => {
    const invalidate = () => {
      rectRef.current = null;
    };
    window.addEventListener("resize", invalidate, { passive: true });
    window.addEventListener("scroll", invalidate, { passive: true });
    return () => {
      cancelAnimationFrame(rafRef.current);
      window.removeEventListener("resize", invalidate);
      window.removeEventListener("scroll", invalidate);
    };
  }, []);

  function flushVars() {
    rafRef.current = 0;
    const el = hostRef.current;
    if (!el) return;
    const { x, y, active } = nextRef.current;
    el.style.setProperty("--pd-x", x.toFixed(3));
    el.style.setProperty("--pd-y", y.toFixed(3));
    el.style.setProperty("--pd-angle", `${Math.round(118 + x * 38 + y * 16)}deg`);
    el.dataset.pdActive = active ? "true" : "false";
  }

  function handlePointerEnter() {
    const el = hostRef.current;
    if (el) rectRef.current = el.getBoundingClientRect();
  }

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const el = hostRef.current;
    if (!el) return;
    const rect = rectRef.current ?? (rectRef.current = el.getBoundingClientRect());
    if (rect.width <= 0 || rect.height <= 0) return;
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    nextRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
      active: true,
    };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(flushVars);
    }
  }

  function handlePointerLeave() {
    rectRef.current = null;
    nextRef.current = { x: 0, y: 0, active: false };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(flushVars);
    }
  }

  return (
    <div
      ref={hostRef}
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role={label ? "img" : undefined}
      aria-label={label}
      className={cn(
        "glass-card-flat group/pd relative isolate flex items-center justify-center overflow-hidden rounded-3xl px-6 select-none",
        size === "lg" ? "min-h-44 py-9" : "min-h-32 py-6",
        className,
      )}
    >
      {/* Cahaya lingkungan lembut agar prisma 3D memantul jernih di mode Terang & Gelap */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at calc(50% + var(--pd-x, 0) * 24%) calc(46% + var(--pd-y, 0) * 22%), rgb(var(--primary) / 0.16), rgb(var(--accent) / 0.08) 40%, transparent 72%)",
        }}
      />

      {/* Panggung Prisma & Pecahan Kaca 3D WebGL2 interaktif (seret untuk memutar) */}
      <LazyPrismaticStage3D
        compact={size === "md"}
        className="absolute inset-0 z-0"
      />

      {/* Lapisan ekstrusi 3D + bevel prismatik di atas panggung kristal */}
      <div
        style={{
          transform:
            "perspective(820px) rotateX(calc(var(--pd-y, 0) * -7deg)) rotateY(calc(var(--pd-x, 0) * 9deg))",
        }}
        className="motion-reduce:transform-none! pointer-events-none relative z-10 inline-grid place-items-center transition-transform duration-450 ease-out group-data-[pd-active=true]/pd:duration-150"
      >
        <span
          aria-hidden="true"
          className={cn(
            "font-display pointer-events-none col-start-1 row-start-1 font-extrabold leading-none tracking-tight text-foreground/18",
            size === "lg" ? "text-7xl sm:text-8xl" : "text-5xl sm:text-6xl",
          )}
          style={{
            transform:
              "translate3d(calc(var(--pd-x, 0) * -4px + 3px), calc(var(--pd-y, 0) * -4px + 4px), 0)",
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
            backgroundImage:
              "linear-gradient(var(--pd-angle, 118deg), rgb(var(--primary)) 0%, #38bdf8 26%, #f472b6 50%, #facc15 74%, rgb(var(--accent)) 100%)",
            filter: "drop-shadow(0 8px 22px rgb(var(--primary) / 0.28))",
          }}
        >
          {text}
        </span>
      </div>
    </div>
  );
}
