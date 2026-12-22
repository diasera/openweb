import { cn } from "@/lib/utils/cn";

/**
 * Kelas `<main>` halaman aplikasi. Dipakai PageShell dan kerangka pemuatan
 * (RouteSkeleton) agar kerangka berdiri tepat di posisi konten aslinya.
 * Top clearance menyamai tinggi fixed Kapsul Atas (mobile 4.5rem, desktop 5.5rem)
 * sehingga ekspansi panel melayang tanpa mendorong konten.
 * `bleed` = halaman mengatur tepinya sendiri (foto Pin sampai ke tepi layar).
 */
export function pageMainClass({
  hideTabBar = false,
  bleed = false,
}: { hideTabBar?: boolean; bleed?: boolean } = {}): string {
  if (bleed) return "";
  return cn(
    "mx-auto max-w-2xl px-4 pt-[calc(4.1rem+var(--safe-top))] md:max-w-4xl lg:max-w-6xl lg:px-6 lg:pt-[calc(5.1rem+var(--safe-top))]",
    hideTabBar ? "pb-8" : "pb-24 lg:pb-12",
  );
}
