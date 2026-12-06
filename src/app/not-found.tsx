import { buttonClass } from "@/components/ui/button";
import { StatusCard } from "@/components/ui/status-card";
import { SpotlightTriggerButton } from "@/components/public/spotlight-trigger-button";
import { MotionLink, MotionPage } from "@/components/motion";

export default function NotFound() {
  return (
    <main className="app-screen bg-bg flex items-center justify-center p-6">
      <MotionPage profile="fade" className="w-full max-w-sm">
        <StatusCard
          code="404"
          prismatic
          title="Halaman tidak ditemukan"
          description="Mungkin sudah dipindahkan, dihapus, atau tautannya tidak valid."
        >
          <MotionLink href="/" className={buttonClass()}>
            Kembali ke Beranda
          </MotionLink>
          <SpotlightTriggerButton label="Cari (⌘K)" />
        </StatusCard>
      </MotionPage>
    </main>
  );
}
