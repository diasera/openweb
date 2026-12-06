export type EcosystemRoomId =
  | "galeri"
  | "anggota"
  | "blog"
  | "agenda"
  | "pesan"
  | "musik";

export interface EcosystemRoomSpec {
  id: EcosystemRoomId;
  label: string;
  href: string;
  summary: string;
  metric: string;
  /** Koordinat pusat modul di viewBox 640×380. */
  cx: number;
  cy: number;
  tone: string;
}

/**
 * Geometri statis isometrik 4-nada untuk figur Anatomy "Mesin Ekosistem Ruang Bersama".
 * Dirancang sebagai Server Component murni (mengikuti anatomy/references/react.md):
 * seluruh path & shading dirender di server, sedangkan interaksi aktif ditangani
 * lapisan klien tipis di `ecosystem-live.tsx`.
 */
function IsoBlock({
  x,
  y,
  w,
  d,
  h,
  topFill,
  leftFill,
  rightFill,
  stroke = "rgb(var(--foreground) / 0.24)",
  accent,
}: {
  x: number;
  y: number;
  w: number;
  d: number;
  h: number;
  topFill: string;
  leftFill: string;
  rightFill: string;
  stroke?: string;
  accent?: string;
}) {
  // Proyeksi isometrik 30°: (dx, dy) -> (x + dx*0.866 - dy*0.866, y + dx*0.5 + dy*0.5)
  const cos = 0.866;
  const sin = 0.5;
  const p = (ix: number, iy: number, iz: number) =>
    `${(x + (ix - iy) * cos).toFixed(1)},${(y + (ix + iy) * sin - iz).toFixed(1)}`;

  return (
    <g>
      {/* Wajah atas */}
      <polygon
        points={`${p(0, 0, h)} ${p(w, 0, h)} ${p(w, d, h)} ${p(0, d, h)}`}
        fill={topFill}
        stroke={stroke}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Wajah kiri (lebih teduh) */}
      <polygon
        points={`${p(0, d, h)} ${p(w, d, h)} ${p(w, d, 0)} ${p(0, d, 0)}`}
        fill={leftFill}
        stroke={stroke}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Wajah kanan (bayangan) */}
      <polygon
        points={`${p(w, 0, h)} ${p(w, d, h)} ${p(w, d, 0)} ${p(w, 0, 0)}`}
        fill={rightFill}
        stroke={stroke}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      {/* Pita aksen atas */}
      {accent && (
        <polygon
          points={`${p(w * 0.16, d * 0.16, h + 0.5)} ${p(w * 0.84, d * 0.16, h + 0.5)} ${p(w * 0.84, d * 0.34, h + 0.5)} ${p(w * 0.16, d * 0.34, h + 0.5)}`}
          fill={accent}
        />
      )}
    </g>
  );
}

export function EcosystemArt() {
  return (
    <svg
      viewBox="0 0 640 360"
      role="img"
      aria-label="Diagram isometrik 6 ruang utama yang terhubung di Ruang Bersama"
      className="block h-auto w-full select-none"
    >
      <defs>
        <pattern
          id="anatomy-iso-grid"
          width="32"
          height="18.48"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 16 0 L 32 9.24 L 16 18.48 L 0 9.24 Z"
            fill="none"
            stroke="rgb(var(--foreground) / 0.05)"
            strokeWidth="0.75"
          />
        </pattern>
      </defs>

      {/* Papan dasar isometrik */}
      <rect width="640" height="360" fill="url(#anatomy-iso-grid)" />

      {/* Plinth dasar ekosistem */}
      <IsoBlock
        x={320}
        y={74}
        w={228}
        d={228}
        h={16}
        topFill="rgb(var(--surface))"
        leftFill="rgb(var(--surface-2))"
        rightFill="rgb(var(--border))"
        stroke="rgb(var(--foreground) / 0.18)"
      />

      {/* Jalur bus sinyal yang menghubungkan 6 ruang ke hub inti di tengah */}
      <g
        stroke="rgb(var(--primary-readable) / 0.45)"
        strokeWidth="1.6"
        strokeDasharray="4 4"
        fill="none"
      >
        <path d="M 320 176 L 210 142" />
        <path d="M 320 176 L 426 142" />
        <path d="M 320 176 L 176 218" />
        <path d="M 320 176 L 460 218" />
        <path d="M 320 176 L 254 252" />
        <path d="M 320 176 L 386 252" />
      </g>

      {/* Hub Inti (Dynamic Island + Mesin Tema) di pusat */}
      <g data-anatomy-hub>
        <IsoBlock
          x={320}
          y={152}
          w={42}
          d={42}
          h={22}
          topFill="rgb(var(--primary) / 0.22)"
          leftFill="rgb(var(--primary) / 0.34)"
          rightFill="rgb(var(--primary) / 0.48)"
          stroke="rgb(var(--primary-readable))"
        />
        <circle cx="320" cy="154" r="5" fill="rgb(var(--primary-readable))" />
      </g>

      {/* 1. Galeri (kiri atas) */}
      <g data-anatomy-part="galeri">
        <IsoBlock
          x={210}
          y={104}
          w={58}
          d={54}
          h={30}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(var(--primary))"
        />
        <IsoBlock
          x={210}
          y={114}
          w={26}
          d={24}
          h={14}
          topFill="rgb(var(--primary) / 0.16)"
          leftFill="rgb(var(--primary) / 0.26)"
          rightFill="rgb(var(--primary) / 0.36)"
          stroke="rgb(var(--primary-readable) / 0.6)"
        />
        <g transform="translate(154, 152)">
          <rect x="-36" y="-12" width="72" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Galeri
          </text>
        </g>
      </g>

      {/* 2. Anggota (kanan atas) */}
      <g data-anatomy-part="anggota">
        <IsoBlock
          x={426}
          y={104}
          w={58}
          d={54}
          h={28}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(56 189 248 / 0.85)"
        />
        <circle
          cx="426"
          cy="108"
          r="9"
          fill="rgb(56 189 248 / 0.2)"
          stroke="rgb(56 189 248)"
          strokeWidth="1.35"
        />
        <g transform="translate(494, 118)">
          <rect x="-44" y="-12" width="88" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Anggota
          </text>
        </g>
      </g>

      {/* 3. Blog / Artikel (kiri tengah) */}
      <g data-anatomy-part="blog">
        <IsoBlock
          x={172}
          y={184}
          w={56}
          d={52}
          h={24}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(244 114 182 / 0.85)"
        />
        <g transform="translate(114, 232)">
          <rect x="-32" y="-12" width="64" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Blog
          </text>
        </g>
      </g>

      {/* 4. Agenda (kanan tengah) */}
      <g data-anatomy-part="agenda">
        <IsoBlock
          x={462}
          y={184}
          w={56}
          d={52}
          h={24}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(250 204 21 / 0.85)"
        />
        <g transform="translate(526, 232)">
          <rect x="-40" y="-12" width="80" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Agenda
          </text>
        </g>
      </g>

      {/* 5. Pesan Anonim & Songfess (kiri bawah) */}
      <g data-anatomy-part="pesan">
        <IsoBlock
          x={254}
          y={222}
          w={54}
          d={50}
          h={22}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(16 185 129 / 0.85)"
        />
        <g transform="translate(226, 304)">
          <rect x="-36" y="-12" width="72" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Pesan
          </text>
        </g>
      </g>

      {/* 6. Musik & Kilas Balik (kanan bawah) */}
      <g data-anatomy-part="musik">
        <IsoBlock
          x={386}
          y={222}
          w={54}
          d={50}
          h={22}
          topFill="rgb(var(--surface-elevated))"
          leftFill="rgb(var(--surface-2))"
          rightFill="rgb(var(--border))"
          accent="rgb(168 85 247 / 0.85)"
        />
        <g transform="translate(414, 304)">
          <rect x="-36" y="-12" width="72" height="22" rx="11" fill="rgb(var(--surface) / 0.92)" stroke="rgb(var(--border))" strokeWidth="1" />
          <text x="0" y="3" textAnchor="middle" fontSize="14" fontWeight="700" fill="rgb(var(--foreground))">
            Musik
          </text>
        </g>
      </g>
    </svg>
  );
}
