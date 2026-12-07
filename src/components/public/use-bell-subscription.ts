"use client";

import { useCallback, useRef, useState } from "react";
import { useDynamicIsland } from "./dynamic-island";
import { postJson } from "@/lib/api/client";
import { isEnvConfigured } from "@/lib/env";
import {
  ensureServiceWorker,
  supportsServiceWorker,
} from "@/lib/pwa/service-worker";
import { STORAGE_KEYS, writeStorage } from "@/lib/utils/storage";

/** Hasil usaha menautkan perangkat ke kanal push. */
type PushEnroll =
  | "granted"
  | "denied"
  | "unsupported"
  | "ios-needs-install"
  | "failed";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const PUSH_PUBLIC_KEY = isEnvConfigured(VAPID_PUBLIC_KEY)
  ? VAPID_PUBLIC_KEY
  : undefined;

function pushCapable(): boolean {
  return (
    supportsServiceWorker() &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export type DevicePushStatus =
  | "granted"
  | "denied"
  | "prompt"
  | "unsupported"
  | "unconfigured";

/** Status kanal Web Push perangkat saat ini (aman dipanggil pasca-hidrasi). */
export function getDevicePushStatus(): DevicePushStatus {
  if (typeof window === "undefined") return "unsupported";
  if (!PUSH_PUBLIC_KEY) return "unconfigured";
  if (!pushCapable()) return "unsupported";
  if (Notification.permission === "granted") return "granted";
  if (Notification.permission === "denied") return "denied";
  return "prompt";
}

/** applicationServerKey harus Uint8Array base64url — konversi standar VAPID. */
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padded = base64.replace(/-/g, "+").replace(/_/g, "/");
  const quotient = padded.length % 4;
  const normalized = quotient ? padded + "=".repeat(4 - quotient) : padded;
  const raw = atob(normalized);
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

/**
 * Izin notifikasi WAJIB diminta pada giliran sinkron klik: Firefox dan Safari
 * menolak permintaan di luar aktivasi pengguna, padahal request jaringan
 * lonceng bisa memakan waktu. Jadi diminta lebih dulu, hasilnya ditunggu nanti.
 */
function requestPushPermission(): Promise<NotificationPermission> | null {
  if (!pushCapable() || !PUSH_PUBLIC_KEY) return null;
  try {
    const request = Promise.resolve(Notification.requestPermission());
    // Bisa tidak pernah ditunggu (lonceng gagal disimpan): jangan jadi
    // unhandled rejection; penunggu berikutnya tetap menerima galatnya.
    request.catch(() => undefined);
    return request;
  } catch {
    return null;
  }
}

async function enrollPushDevice(
  permissionRequest: Promise<NotificationPermission> | null,
): Promise<PushEnroll> {
  if (!permissionRequest || !PUSH_PUBLIC_KEY) return "unsupported";
  try {
    const permission = await permissionRequest;
    if (permission !== "granted") return "denied";

    const registration = await ensureServiceWorker();
    if (!registration) return "unsupported";
    const existing = await registration.pushManager.getSubscription();
    const subscription =
      existing ??
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(PUSH_PUBLIC_KEY),
      }));

    const payload = subscription.toJSON();
    if (!payload.endpoint || !payload.keys?.p256dh || !payload.keys?.auth) {
      return "failed";
    }
    await postJson(
      "/api/push/subscribe",
      { endpoint: payload.endpoint, keys: payload.keys },
      "Gagal menautkan perangkat",
    );
    return "granted";
  } catch (error) {
    // browser seluler menolak subscribe sebelum situs di-install sebagai PWA.
    if (error instanceof DOMException && error.name === "NotSupportedError") {
      return "ios-needs-install";
    }
    return "failed";
  }
}

async function releasePushDevice(): Promise<void> {
  if (!pushCapable()) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const subscription = await registration?.pushManager.getSubscription();
    await subscription?.unsubscribe();
  } catch {
    /* best-effort: server sudah menghapus baris langganan via /api/bell. */
  }
}

const ENROLL_NOTICES: Record<
  PushEnroll,
  { description: string; status: "success" | "error" } | null
> = {
  granted: {
    status: "success",
    description: "Update terbaru akan langsung muncul di perangkat ini.",
  },
  denied: {
    status: "success",
    description:
      "Izin notifikasi browser ditolak — update tetap tersedia di halaman notifikasi.",
  },
  unsupported: {
    status: "success",
    description:
      "Browser ini belum mendukung push — update tetap tersedia di halaman notifikasi.",
  },
  "ios-needs-install": {
    status: "success",
    description:
      "Untuk push di iPhone/iPad: menu Bagikan → Tambahkan ke Layar Utama, lalu nyalakan lonceng dari aplikasi.",
  },
  failed: null, // pesan error generik dari catch utama.
};

/** Satu alur bersama untuk seluruh toggle lonceng + feedback Kapsul Atas. */
export function useBellSubscription(initialEnabled: boolean) {
  const [enabled, setEnabledState] = useState(initialEnabled);
  const [pending, setPending] = useState(false);
  // Ref menahan klik ganda dalam satu frame, sebelum state `pending` ter-render.
  const pendingRef = useRef(false);
  const { showNotice, updateNotice } = useDynamicIsland();

  const setEnabled = useCallback(
    async (nextEnabled: boolean) => {
      if (pendingRef.current) return false;
      pendingRef.current = true;
      setPending(true);
      // Sebelum `await` pertama agar masih di dalam aktivasi pengguna.
      const permissionRequest = nextEnabled ? requestPushPermission() : null;
      const noticeId = showNotice({
        status: "loading",
        title: nextEnabled
          ? "Mengaktifkan notifikasi"
          : "Mematikan notifikasi",
        description: "Menyimpan pilihan kamu…",
      });

      try {
        const data = await postJson<{
          enabled?: boolean;
        }>(
          "/api/bell",
          { enabled: nextEnabled },
          "Gagal menyimpan pilihan",
        );

        const saved = Boolean(data.enabled);
        setEnabledState(saved);

        if (saved) {
          writeStorage(STORAGE_KEYS.notificationPrompt, "1");
          // Lonceng berhasil menyala — tautkan perangkat ini ke kanal push.
          const enroll = await enrollPushDevice(permissionRequest);
          const notice =
            enroll === "failed"
              ? {
                  status: "success" as const,
                  description:
                    "Notifikasi aktif di halaman ini; kanal push perangkat gagal ditautkan.",
                }
              : ENROLL_NOTICES[enroll];
          updateNotice(noticeId, {
            status: notice?.status ?? "success",
            title: "Notifikasi aktif",
            description: notice?.description,
            duration: 2600,
          });
        } else {
          await releasePushDevice();
          updateNotice(noticeId, {
            status: "success",
            title: "Notifikasi dimatikan",
            description: "Kamu tidak lagi mengikuti update website.",
            duration: 1800,
          });
        }
        return true;
      } catch (error) {
        updateNotice(noticeId, {
          status: "error",
          title: "Pilihan belum tersimpan",
          description:
            error instanceof Error ? error.message : "Silakan coba lagi.",
          duration: 2400,
        });
        return false;
      } finally {
        pendingRef.current = false;
        setPending(false);
      }
    },
    [showNotice, updateNotice],
  );

  return { enabled, pending, setEnabled };
}
