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
 * Footer Dock Arsitektural Liquid Glass (terinspirasi craft `footer.design`):
 * menata direktori seluruh ruang komunitas secara rapi dengan target sentuh
 * nyaman di ponsel & desktop serta hak cipta otomatis sesuai zona waktu situs.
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
    <footer className={cn("cv-auto pt-2", className)}>
      <div className="glass-card relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 max-w-sm">
            <p className="font-display text-headline font-bold tracking-tight text-foreground">
              {siteName}
            </p>
            <p className="text-muted mt-1 text-caption1 leading-relaxed text-balance">
              {line}
            </p>
          </div>

          <nav
            aria-label="Tautan situs"
            className="flex flex-col gap-2.5 sm:items-end"
          >
            <div className="flex flex-wrap gap-1.5 sm:justify-end">
              {EXPLORE_LINKS.map((link) => (
                <MotionLink
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  className="motion-pressable glass-pill-subtle text-foreground/85 hover:text-foreground inline-flex min-h-9 items-center rounded-full px-3 text-caption1 font-semibold transition-colors"
                >
                  {link.label}
                </MotionLink>
              ))}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5 sm:justify-end">
              {COMMUNITY_LINKS.map((link) => (
                <MotionLink
                  key={link.href}
                  href={link.href}
                  prefetch={false}
                  className="text-muted hover:text-foreground inline-flex min-h-9 items-center text-caption1 font-medium transition-colors"
                >
                  {link.label}
                </MotionLink>
              ))}
            </div>
          </nav>
        </div>
      </div>
    </footer>
  );
}
