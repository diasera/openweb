"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import * as m from "motion/react-m";
import { Bell, X } from "lucide-react";
import { useLiquidJelly } from "@/components/motion";
import { Button } from "@/components/ui/button";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import { IconPlate } from "@/components/ui/icon-plate";
import {
  hasStorage,
  readStorage,
  STORAGE_KEYS,
  writeStorage,
} from "@/lib/utils/storage";
import { useBellSubscription } from "./use-bell-subscription";

const SNOOZE_MS = 7 * 86_400_000;

function isPromptSuppressed(): boolean {
  const stored = readStorage(STORAGE_KEYS.notificationPrompt);
  if (!stored) return false;
  if (stored === "1") return true;
  const until = Number.parseInt(stored, 10);
  return Number.isFinite(until) && Date.now() < until;
}

/**
 * Banner kaca ringkas ajakan notifikasi (mendukung usap-bawah / usap-kanan
 * bergaya optik modern via `useLiquidJelly` dan menghormati `--tabbar-clearance` +
 * `--safe-bottom` agar tidak pernah bertabrakan dengan Tab Bar).
 */
export function NotifPrompt({
  siteName,
  canSubscribe = true,
}: {
  siteName: string;
  canSubscribe?: boolean;
}) {
  const [show, setShow] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const bell = useBellSubscription(false);

  useEffect(() => {
    if (!canSubscribe || !hasStorage() || isPromptSuppressed()) return;
    if (
      typeof Notification !== "undefined" &&
      Notification.permission !== "default"
    ) {
      return;
    }
    const timer = setTimeout(() => setShow(true), 2500);
    return () => clearTimeout(timer);
  }, [canSubscribe]);

  const dismissForever = useCallback(() => {
    writeStorage(STORAGE_KEYS.notificationPrompt, "1");
    setShow(false);
  }, []);

  const snooze = useCallback(() => {
    writeStorage(STORAGE_KEYS.notificationPrompt, String(Date.now() + SNOOZE_MS));
    setShow(false);
  }, []);

  const jelly = useLiquidJelly(panelRef, {
    axis: "both",
    allowUp: false,
    allowLeft: false,
    maxShiftX: 28,
    maxShiftY: 22,
    maxStretchX: 0.08,
    maxStretchY: 0.1,
    commitThresholdDownPx: 34,
    commitThresholdRightPx: 56,
    onCommitPull: snooze,
  });

  async function allow() {
    if (await bell.setEnabled(true)) dismissForever();
  }

  if (!show) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(var(--tabbar-clearance)+var(--safe-bottom))] z-40 flex justify-center px-3 lg:inset-x-auto lg:bottom-20 lg:right-5 lg:px-0">
      <m.section
        ref={panelRef}
        aria-label="Ajakan notifikasi"
        data-pinching={jelly.pinching || undefined}
        {...jelly.handlers}
        style={{
          x: jelly.motionValues.x,
          y: jelly.motionValues.y,
          scaleX: jelly.motionValues.scaleX,
          scaleY: jelly.motionValues.scaleY,
          transformOrigin: jelly.transformOrigin,
        }}
        className="pointer-events-auto relative w-full max-w-md touch-none select-none"
      >
        <CrystalGlass
          clarity="sheet"
          bezel={22}
          thickness={12}
          className="animate-fade-in flex w-full items-center gap-3 rounded-ios-lg py-2.5 pl-2.5 pr-2"
        >
          <IconPlate icon={Bell} className="gloss bg-primary text-primary-foreground" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-subhead font-semibold leading-tight">
              Aktifkan notifikasi
            </p>
            <p className="text-muted truncate text-caption1">
              Kabar artikel &amp; update terbaru dari {siteName}.
            </p>
          </div>
          <Button
            size="sm"
            onClick={allow}
            disabled={bell.pending}
            className="shrink-0"
          >
            {bell.pending ? "Mengaktifkan…" : "Izinkan"}
          </Button>
          <button
            type="button"
            onClick={snooze}
            aria-label="Ingatkan lagi nanti"
            title="Tunda 7 hari"
            className="motion-pressable text-muted hover:bg-foreground/8 hover:text-foreground grid size-9 shrink-0 place-items-center rounded-full transition-colors"
          >
            <X className="size-4.5" aria-hidden="true" />
          </button>
        </CrystalGlass>
      </m.section>
    </div>
  );
}
