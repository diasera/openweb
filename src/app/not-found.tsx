import { buttonClass } from "@/components/ui/button";
import { PrismaticDisplay } from "@/components/ui/prismatic-display";
import { StatusCard } from "@/components/ui/status-card";
import { SpotlightTriggerButton } from "@/components/public/spotlight-trigger-button";
import { MotionLink, MotionPage } from "@/components/motion";

export default function NotFound() {
  return (
    <main className="app-screen flex items-center justify-center px-6 pt-[calc(var(--island-bottom)+1.5rem+var(--safe-top))] pb-[calc(var(--tabbar-clearance)+1.5rem+var(--safe-bottom))]">
      <MotionPage profile="fade" className="w-full max-w-sm">
        <StatusCard
          code="404"
          hero={
            <PrismaticDisplay
              text="404"
              label="Kode status 404"
              size="lg"
              className="mb-4"
            />
          }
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
