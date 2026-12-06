import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { listReveal } from "@/components/motion";
import { cardClass } from "@/components/ui/card";
import { Chip, type ChipProps } from "@/components/ui/chip";
import { cn } from "@/lib/utils/cn";

/**
 * Daftar admin satu bentuk untuk pesan, anggota, artikel, acara, album,
 * komentar, pengunjung, notifikasi, akun admin, dan playlist: elemen depan,
 * judul + badge, isi opsional, metadata, lalu klaster aksi. Baris pertama
 * masuk berurutan; sisanya bangkit saat digulir (listReveal).
 */
export function AdminList({
  label,
  children,
  className,
}: {
  label: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <ul aria-label={label} className={cn("space-y-2.5", className)}>
      {children}
    </ul>
  );
}

export function AdminRow({
  index = 0,
  leading,
  title,
  badges,
  meta,
  actions,
  highlight = false,
  align = "center",
  children,
}: {
  index?: number;
  leading?: ReactNode;
  title?: ReactNode;
  badges?: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  /** Baris yang perlu perhatian (pesan baru): tepi aksen + tint lembut. */
  highlight?: boolean;
  align?: "center" | "start";
  children?: ReactNode;
}) {
  const reveal = listReveal(index);
  return (
    <li className={reveal.className} style={reveal.style}>
      <article
        className={cardClass(
          "elevated",
          cn(
            "relative flex gap-3 overflow-hidden p-3 sm:p-3.5",
            align === "center" ? "items-center" : "items-start",
            highlight && "border-primary/30 bg-primary/[0.035]",
          ),
        )}
      >
        {highlight && (
          <span aria-hidden="true" className="bg-primary absolute inset-y-3 left-0 w-1 rounded-r-full" />
        )}
        {leading && <div className="shrink-0">{leading}</div>}
        <div className="min-w-0 flex-1">
          {title && (
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="min-w-0 truncate font-semibold">{title}</p>
              {badges}
            </div>
          )}
          {children && <div className={title ? "mt-1" : undefined}>{children}</div>}
          {meta && <div className="text-muted mt-1 truncate text-xs">{meta}</div>}
        </div>
        {actions && <div className="-mr-1 flex shrink-0 items-center gap-0.5">{actions}</div>}
      </article>
    </li>
  );
}

const BADGE_CHIP_VARIANT = {
  primary: "softPrimary",
  neutral: "soft",
  success: "success",
  warning: "warning",
  danger: "danger",
  outline: "outline",
} as const satisfies Record<string, NonNullable<ChipProps["variant"]>>;

export type BadgeTone = keyof typeof BADGE_CHIP_VARIANT;

/** Badge status kecil (Terbit, Draf, Diblokir, Baru, Owner, …) berbasis Chip Liquid Glass. */
export function StatusBadge({
  tone = "neutral",
  live = false,
  children,
}: {
  tone?: BadgeTone;
  /** Titik berdenyut untuk status yang menunggu tindakan. */
  live?: boolean;
  children: ReactNode;
}) {
  return (
    <Chip
      variant={BADGE_CHIP_VARIANT[tone]}
      className="shrink-0 gap-1.5 px-2 py-0.5 text-caption2 font-semibold"
    >
      {live && <span className="motion-live-dot size-1.5" aria-hidden="true" />}
      {children}
    </Chip>
  );
}

/** Ubin ikon di depan baris (album, lagu, notifikasi). */
export function LeadingIcon({
  icon: Icon,
  className = "glass-well text-muted",
  wide = false,
}: {
  icon: LucideIcon;
  /** Kelas warna (latar + teks) tone. */
  className?: string;
  /** Rasio 16:11 selebar thumbnail cover artikel. */
  wide?: boolean;
}) {
  return (
    <span
      className={cn("grid place-items-center rounded-xl", wide ? "h-11 w-16" : "size-11", className)}
      aria-hidden="true"
    >
      <Icon className="size-5" />
    </span>
  );
}

/** Ubin tanggal ala ikon Kalender (acara). */
export function LeadingDate({
  day,
  month,
  muted = false,
}: {
  day: string;
  month: string;
  muted?: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className="glass-well w-12 overflow-hidden rounded-xl text-center leading-none"
    >
      <span
        className={cn(
          "block py-0.5 text-caption2 font-bold uppercase",
          muted
            ? "bg-foreground/[0.06] text-muted dark:bg-white/[0.08]"
            : "gloss bg-primary text-primary-foreground",
        )}
      >
        {month}
      </span>
      <span className={cn("block py-1.5 text-lg font-bold tabular-nums", muted && "text-muted")}>{day}</span>
    </span>
  );
}
