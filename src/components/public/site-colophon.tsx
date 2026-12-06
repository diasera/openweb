import { ArrowUp } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { zonedParts } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";

const EXPLORE_LINKS = [
  { href: "/galeri", label: "Galeri" },
  { href: "/album", label: "Album" },
  { href: "/blog", label: "Blog" },
  { href: "/agenda", label: "Agenda" },
] as const;

const COMMUNITY_LINKS = [
  { href: "/anggota", label: "Anggota" },
  { href: "/pesan", label: "Pesan" },
  { href: "/kilas-balik", label: "Kilas Balik" },
  { href: "/tentang", label: "Tentang" },
  { href: "/privasi", label: "Privasi" },
] as const;

/**
 * Footer Monolith Liquid Glass (terinspirasi craft `footer.design` & `outclass.design`):
 * kartu kaca konsentris dengan label mikro berjarak, pembagi hairline, tautan
 * sentuh lega, serta tombol kembali ke atas agar menyatu rapi dengan Tab Bar.
 */
export function SiteColophon({
  siteName,
  footerText,
  className,
}: {
  siteName: string;
  footerText?: string | null;
  className?: string;
}) {
  const year = zonedParts(new Date()).year;
  const text = footerText?.trim();
  const line = text?.includes("©")
    ? text
    : `© ${year} ${siteName}${text ? ` · ${text}` : ""}`;

  return (
    <footer className={cn("cv-auto pt-3", className)}>
      <div className="glass-card aurora relative overflow-hidden rounded-[1.75rem] p-5 sm:p-7">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 max-w-sm space-y-2">
            <span className="glass-pill-subtle text-muted inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em]">
              <span className="bg-tone-green size-1.5 rounded-full" aria-hidden="true" />
              Ruang Komunitas
            </span>
            <p className="font-display text-title3 font-bold tracking-tight text-foreground">
              {siteName}
            </p>
            <p className="text-muted text-caption1 leading-relaxed text-balance">
              {line}
            </p>
          </div>

          <nav
            aria-label="Tautan situs"
            className="grid grid-cols-2 gap-6 sm:flex sm:gap-10"
          >
            <div className="space-y-2">
              <p className="text-muted text-[10px] font-bold uppercase tracking-[0.12em]">
                Jelajahi
              </p>
              <div className="flex flex-col gap-0.5">
                {EXPLORE_LINKS.map((link) => (
                  <MotionLink
                    key={link.href}
                    href={link.href}
                    prefetch={false}
                    className="motion-pressable text-foreground/82 hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08] -ml-2.5 inline-flex min-h-8 w-fit items-center rounded-full px-2.5 text-caption1 font-medium transition-colors"
                  >
                    {link.label}
                  </MotionLink>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-muted text-[10px] font-bold uppercase tracking-[0.12em]">
                Komunitas
              </p>
              <div className="flex flex-col gap-0.5">
                {COMMUNITY_LINKS.map((link) => (
                  <MotionLink
                    key={link.href}
                    href={link.href}
                    prefetch={false}
                    className="motion-pressable text-foreground/82 hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08] -ml-2.5 inline-flex min-h-8 w-fit items-center rounded-full px-2.5 text-caption1 font-medium transition-colors"
                  >
                    {link.label}
                  </MotionLink>
                ))}
              </div>
            </div>
          </nav>
        </div>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-foreground/10 pt-4 dark:border-white/10">
          <p className="text-muted text-caption2 font-medium tabular-nums">
            {year} · {siteName}
          </p>
          <a
            href="#main-content"
            className="motion-pressable glass-pill-subtle text-foreground/85 hover:text-foreground inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-caption2 font-semibold transition-colors"
          >
            <span>Ke atas</span>
            <ArrowUp className="size-3.5" aria-hidden="true" />
          </a>
        </div>
      </div>
    </footer>
  );
}
