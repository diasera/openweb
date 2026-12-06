import { cn } from "@/lib/utils/cn";

/**
 * Kelas `<main>` halaman aplikasi. Dipakai PageShell dan kerangka pemuatan
 * (RouteSkeleton) agar kerangka berdiri tepat di posisi konten aslinya.
 * Top clearance menyamai tinggi fixed Dynamic Island (mobile 4.5rem, desktop 5.5rem)
 * sehingga ekspansi panel melayang tanpa mendorong konten.
 */
export function pageMainClass(hideTabBar = false): string {
  return cn(
    "mx-auto max-w-2xl px-4 pt-[calc(4.35rem+var(--safe-top))] md:max-w-4xl lg:max-w-6xl lg:px-6 lg:pt-[calc(5.25rem+var(--safe-top))]",
    hideTabBar ? "pb-10" : "pb-32 lg:pb-16",
  );
}
