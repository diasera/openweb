import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { HairlineFigure } from "@/components/illustrations/hairline";
import { OfflineRetryAction } from "@/components/public/offline-retry-action";

export const metadata: Metadata = {
  title: "Sedang Offline",
  robots: { index: false, follow: false },
};

/** Fallback navigasi saat offline — di-precache oleh service worker. */
export default function OfflinePage() {
  return (
    <main className="app-screen bg-bg flex items-center justify-center p-6">
      <Card variant="elevated" className="w-full max-w-sm p-8 text-center">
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
    </main>
  );
}
