import { buttonClass } from "@/components/ui/button";
import { StatusCard } from "@/components/ui/status-card";
import { SpotlightTriggerButton } from "@/components/public/spotlight-trigger-button";
import { MotionLink, MotionPage } from "@/components/motion";

/**
 * Halaman 404 ringan (0 ketergantungan Three.js/lazy-3d di root manifest)
 * dengan tampilan tipografi prismatik CSS murni.
 */
export default function NotFound() {
  return (
    <main className="app-screen flex items-center justify-center px-6 pt-[calc(var(--island-bottom)+1.5rem+var(--safe-top))] pb-[calc(var(--tabbar-clearance)+1.5rem+var(--safe-bottom))]">
      <MotionPage profile="fade" className="w-full max-w-sm">
        <StatusCard
          code="404"
          hero={
            <div
              role="img"
              aria-label="Kode status 404"
              className="glass-card-flat relative mb-4 flex min-h-36 items-center justify-center overflow-hidden rounded-3xl px-6 py-8 select-none"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{
                  background:
                    "radial-gradient(circle at 30% 25%, rgb(var(--primary) / 0.18), transparent 58%), radial-gradient(circle at 75% 75%, rgb(var(--canvas-a) / 0.2), transparent 60%)",
                }}
              />
              <span
                aria-hidden="true"
                className="font-display relative text-7xl font-extrabold leading-none tracking-tight text-foreground sm:text-8xl"
              >
                404
              </span>
            </div>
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
