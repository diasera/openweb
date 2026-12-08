"use client";

import { useEffect, useRef, type CSSProperties, type PointerEvent } from "react";
import { cn } from "@/lib/utils/cn";

export type HairlineKind =
  | "gallery"
  | "agenda"
  | "messages"
  | "articles"
  | "saved"
  | "search"
  | "offline";

const BACK_STYLE: CSSProperties = {
  transform: "translate3d(calc(var(--hl-x, 0) * -3px), calc(var(--hl-y, 0) * -2.5px), 0)",
  transition: "transform 280ms cubic-bezier(0.16, 1, 0.3, 1)",
};
const MID_STYLE: CSSProperties = {
  transform: "translate3d(calc(var(--hl-x, 0) * 2px), calc(var(--hl-y, 0) * 2px), 0)",
  transition: "transform 260ms cubic-bezier(0.16, 1, 0.3, 1)",
};
const FRONT_STYLE: CSSProperties = {
  transform: "translate3d(calc(var(--hl-x, 0) * 5.5px), calc(var(--hl-y, 0) * 4.5px), 0)",
  transition: "transform 220ms cubic-bezier(0.16, 1, 0.3, 1)",
};

/**
 * Sistem ilustrasi isometrik tipis bergaya Hairline (Pola Sarang Laba-Laba).
 * Filosofi: lukiskan ruang/objek yang menanti diisi ("draw the absence, not a
 * sad face"), 1 aksen warna tema, komposisi bersih di 160px, merespons pointer
 * lembut via variabel CSS (0 React re-render) tanpa loop animasi latar belakang.
 */
export function HairlineFigure({
  kind,
  size = 156,
  className,
}: {
  kind: HairlineKind;
  size?: number;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const rectRef = useRef<DOMRect | null>(null);
  const rafRef = useRef(0);
  const pendingRef = useRef({ x: 0, y: 0 });

  useEffect(() => {
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  function flushVars() {
    rafRef.current = 0;
    const el = hostRef.current;
    if (!el) return;
    el.style.setProperty("--hl-x", pendingRef.current.x.toFixed(3));
    el.style.setProperty("--hl-y", pendingRef.current.y.toFixed(3));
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
    pendingRef.current = {
      x: Math.max(-1, Math.min(1, nx)),
      y: Math.max(-1, Math.min(1, ny)),
    };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(flushVars);
    }
  }

  function handlePointerLeave() {
    rectRef.current = null;
    pendingRef.current = { x: 0, y: 0 };
    if (!rafRef.current) {
      rafRef.current = requestAnimationFrame(flushVars);
    }
  }

  const backStyle = BACK_STYLE;
  const midStyle = MID_STYLE;
  const frontStyle = FRONT_STYLE;

  return (
    <div
      ref={hostRef}
      aria-hidden="true"
      onPointerEnter={handlePointerEnter}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={cn(
        "relative inline-grid place-items-center select-none",
        className,
      )}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 180 180"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="size-full overflow-visible"
      >
        {/* Piringan bayangan isometrik halus yang selalu sama di 7 varian */}
        <g style={backStyle} className="motion-reduce:transform-none!">
          <path
            d="M90 148 L154 116 L90 84 L26 116 Z"
            fill="rgb(var(--foreground) / 0.035)"
            stroke="rgb(var(--border))"
            strokeWidth="1.1"
          />
          <path
            d="M58 100 L122 132 M122 100 L58 132"
            stroke="rgb(var(--foreground) / 0.06)"
            strokeWidth="0.9"
            strokeDasharray="3 4"
          />
        </g>

        {kind === "gallery" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Bingkai kartu belakang */}
              <path
                d="M42 98 L90 74 L138 98 L90 122 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.25)"
                strokeWidth="1.25"
              />
              {/* Bingkai foto isometrik berdiri */}
              <path
                d="M52 96 L52 46 L116 32 L116 82 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.65)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M58 88 L58 52 L110 40 L110 76 Z"
                fill="rgb(var(--surface-2) / 0.65)"
                stroke="rgb(var(--foreground) / 0.2)"
                strokeWidth="1"
              />
              {/* Garis bukit kosong di dalam bingkai */}
              <path
                d="M60 80 L76 64 L88 73 L99 60 L109 70"
                stroke="rgb(var(--foreground) / 0.35)"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              <circle
                cx="73"
                cy="56"
                r="4.5"
                fill="rgb(var(--primary) / 0.16)"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.35"
              />
              {/* Kartu slide kecil melayang */}
              <path
                d="M114 96 L142 82 L142 104 L114 118 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M122 101 L134 95"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </g>
          </>
        )}

        {kind === "agenda" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Dudukan kalender meja isometrik */}
              <path
                d="M44 108 L92 84 L136 106 L88 130 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.55)"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
              <path
                d="M52 102 L58 50 L122 36 L116 88 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.7)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              {/* Kisi tanggal kalender */}
              <path
                d="M63 63 L115 51 M61 75 L113 63 M77 50 L73 86 M97 45 L93 81"
                stroke="rgb(var(--foreground) / 0.18)"
                strokeWidth="1"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              {/* Ring penjilid atas */}
              <path
                d="M72 47 C72 39 78 37 78 45 M90 43 C90 35 96 33 96 41 M108 39 C108 31 114 29 114 37"
                stroke="rgb(var(--foreground) / 0.7)"
                strokeWidth="1.35"
                strokeLinecap="round"
              />
              {/* Pin penanda hari */}
              <circle
                cx="103"
                cy="70"
                r="7.5"
                fill="rgb(var(--primary) / 0.14)"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.4"
              />
              <circle cx="103" cy="70" r="2.2" fill="rgb(var(--primary-readable))" />
            </g>
          </>
        )}

        {kind === "messages" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Amplop isometrik terbuka */}
              <path
                d="M44 104 L94 79 L140 102 L90 127 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.65)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M44 104 L92 106 L140 102"
                stroke="rgb(var(--foreground) / 0.3)"
                strokeWidth="1.1"
                strokeLinejoin="round"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              {/* Lembar pesan mengambang dari dalam amplop */}
              <path
                d="M66 94 L66 48 L116 36 L116 82 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M76 62 L106 55 M76 72 L100 66 M76 82 L94 78"
                stroke="rgb(var(--foreground) / 0.35)"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              {/* Not kecil songfess */}
              <circle
                cx="128"
                cy="58"
                r="3.2"
                fill="rgb(var(--primary-readable))"
              />
              <path
                d="M131 58 L131 44 L139 42"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.35"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </g>
          </>
        )}

        {kind === "articles" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Buku terbuka isometrik */}
              <path
                d="M36 96 L88 70 L90 120 L38 146 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.65)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M88 70 L142 96 L140 144 L90 120 Z"
                fill="rgb(var(--surface-2) / 0.55)"
                stroke="rgb(var(--foreground) / 0.65)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              {/* Garis teks halaman kiri */}
              <path
                d="M49 102 L77 88 M49 112 L77 98 M49 122 L70 112"
                stroke="rgb(var(--foreground) / 0.25)"
                strokeWidth="1.15"
                strokeLinecap="round"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              {/* Pena stylus miring di atas halaman kanan */}
              <path
                d="M104 86 L134 40 L141 44 L111 90 L102 93 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M100 96 L124 108"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeDasharray="2 3"
              />
            </g>
          </>
        )}

        {kind === "saved" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Kotak arsip terbuka isometrik */}
              <path
                d="M46 92 L90 70 L134 92 L90 114 Z"
                fill="rgb(var(--surface-2) / 0.7)"
                stroke="rgb(var(--foreground) / 0.55)"
                strokeWidth="1.3"
                strokeLinejoin="round"
              />
              <path
                d="M46 92 L46 122 L90 144 L134 122 L134 92"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.68)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M90 114 L90 144"
                stroke="rgb(var(--foreground) / 0.45)"
                strokeWidth="1.2"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              {/* Pita bookmark melayang */}
              <path
                d="M78 42 L102 42 L102 88 L90 78 L78 88 Z"
                fill="rgb(var(--primary) / 0.14)"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.4"
                strokeLinejoin="round"
              />
            </g>
          </>
        )}

        {kind === "search" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Kartu hasil kosong samar */}
              <path
                d="M44 102 L90 78 L136 102 L90 126 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.35)"
                strokeWidth="1.2"
              />
              <circle
                cx="86"
                cy="74"
                r="24"
                fill="rgb(var(--surface) / 0.85)"
                stroke="rgb(var(--foreground) / 0.72)"
                strokeWidth="1.45"
              />
              <circle
                cx="86"
                cy="74"
                r="16"
                stroke="rgb(var(--foreground) / 0.18)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              <path
                d="M104 91 L126 113"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="3.2"
                strokeLinecap="round"
              />
              <circle cx="86" cy="74" r="3" fill="rgb(var(--primary-readable))" />
            </g>
          </>
        )}

        {kind === "offline" && (
          <>
            <g style={midStyle} className="motion-reduce:transform-none!">
              {/* Kepingan menara sinyal isometrik */}
              <path
                d="M90 66 L108 118 L90 126 L72 118 Z"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--foreground) / 0.68)"
                strokeWidth="1.35"
                strokeLinejoin="round"
              />
              <path
                d="M90 66 L90 126"
                stroke="rgb(var(--foreground) / 0.25)"
                strokeWidth="1.1"
              />
              {/* Gelombang putus */}
              <path
                d="M66 56 A30 30 0 0 1 114 56"
                stroke="rgb(var(--foreground) / 0.3)"
                strokeWidth="1.3"
                strokeLinecap="round"
                strokeDasharray="4 5"
              />
              <path
                d="M54 44 A46 46 0 0 1 126 44"
                stroke="rgb(var(--foreground) / 0.18)"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeDasharray="4 6"
              />
            </g>
            <g style={frontStyle} className="motion-reduce:transform-none!">
              <circle
                cx="90"
                cy="62"
                r="5"
                fill="rgb(var(--surface))"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.5"
              />
              <path
                d="M66 46 L114 82"
                stroke="rgb(var(--primary-readable))"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </g>
          </>
        )}
      </svg>
    </div>
  );
}
