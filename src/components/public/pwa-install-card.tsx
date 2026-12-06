"use client";

import { useEffect, useState } from "react";
import { Download, Share, Smartphone } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

/**
 * Kartu pemasangan aplikasi PWA untuk /profil:
 * - Android / Desktop Chromium: menangkap `beforeinstallprompt` dan memicu dialog install native.
 * - iOS Safari: menampilkan panduan singkat "Bagikan → Tambahkan ke Layar Utama".
 * - Tersembunyi otomatis bila aplikasi sudah berjalan dalam mode `standalone`.
 */
export function PwaInstallCard({ siteName }: { siteName: string }) {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosHint, setShowIosHint] = useState(false);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in window.navigator &&
        Boolean((window.navigator as { standalone?: boolean }).standalone));
    if (standalone) return;

    const ua = window.navigator.userAgent;
    const isIos = /iPad|iPhone|iPod/.test(ua) && !("MSStream" in window);
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    if (isIos && isSafari) {
      const frame = requestAnimationFrame(() => setShowIosHint(true));
      return () => cancelAnimationFrame(frame);
    }

    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };

    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (installed || (!deferredPrompt && !showIosHint)) return null;

  return (
    <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span
          className="bg-primary/12 text-primary-readable grid size-10 shrink-0 place-items-center rounded-2xl"
          aria-hidden="true"
        >
          <Smartphone className="size-5" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold">Pasang {siteName}</p>
          <p className="text-muted text-caption1 leading-snug">
            {showIosHint ? (
              <>
                Ketuk tombol{" "}
                <Share
                  className="inline size-3.5 align-[-2px]"
                  aria-hidden="true"
                />{" "}
                Bagikan di Safari, lalu pilih <strong>Tambahkan ke Layar Utama</strong>.
              </>
            ) : (
              "Buka lebih cepat langsung dari layar utama seperti aplikasi native."
            )}
          </p>
        </div>
      </div>
      {deferredPrompt && (
        <button
          type="button"
          onClick={async () => {
            await deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice.outcome === "accepted") {
              setDeferredPrompt(null);
              setInstalled(true);
            }
          }}
          className={buttonClass({ size: "sm" })}
        >
          <Download className="size-3.5" aria-hidden="true" />
          Pasang
        </button>
      )}
    </Card>
  );
}
