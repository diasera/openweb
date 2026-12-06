import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { HairlineFigure } from "@/components/illustrations/hairline";
import { OfflineRetryAction } from "@/components/public/offline-retry-action";
import { MotionPage } from "@/components/motion";

export const metadata: Metadata = {
  title: "Sedang Offline",
  robots: { index: false, follow: false },
};

/** Fallback navigasi saat offline — di-precache oleh service worker. */
export default function OfflinePage() {
  return (
    <main className="app-screen flex items-center justify-center px-6 pt-[calc(var(--island-bottom)+1.5rem+var(--safe-top))] pb-[calc(var(--tabbar-clearance)+1.5rem+var(--safe-bottom))]">
      <MotionPage profile="fade" className="w-full max-w-sm">
        <Card variant="elevated" className="w-full p-8 text-center">
          <div className="mb-2 flex justify-center">
            <HairlineFigure kind="offline" size={140} />
          </div>
          <h1 className="font-display text-lg font-bold">Tidak ada koneksi</h1>
          <p className="text-muted mt-1 text-sm leading-relaxed">
            Periksa sambungan internet kamu. Halaman akan dimuat ulang otomatis
            begitu jaringan kembali tersambung.
          </p>
          <OfflineRetryAction />
        </Card>
      </MotionPage>
    </main>
  );
}
