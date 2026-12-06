import { MotionLink } from "@/components/motion";
import { zonedParts } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";

const COLOPHON_LINKS = [
  { href: "/galeri", label: "Galeri" },
  { href: "/album", label: "Album" },
  { href: "/blog", label: "Blog" },
  { href: "/agenda", label: "Agenda" },
  { href: "/anggota", label: "Anggota" },
  { href: "/pesan", label: "Pesan" },
  { href: "/kilas-balik", label: "Kilas Balik" },
  { href: "/tentang", label: "Tentang" },
  { href: "/privasi", label: "Privasi" },
] as const;

/**
 * Kolofon situs lengkap & seimbang untuk desktop maupun mobile:
 * menyajikan direktori cepat seluruh ruang komunitas dan teks hak cipta
 * dengan tahun otomatis sesuai zona waktu situs.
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
    <footer
      className={cn(
        "border-border/70 text-muted border-t pt-7 text-center text-caption1",
        className,
      )}
    >
      <nav
        aria-label="Tautan situs"
        className="mb-3 flex flex-wrap justify-center gap-x-5 gap-y-2"
      >
        {COLOPHON_LINKS.map((link) => (
          <MotionLink
            key={link.href}
            href={link.href}
            prefetch={false}
            className="hover:text-foreground inline-flex min-h-8 items-center font-medium transition-colors"
          >
            {link.label}
          </MotionLink>
        ))}
      </nav>
      <p className="text-balance">{line}</p>
    </footer>
  );
}
