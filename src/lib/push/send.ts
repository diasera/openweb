import "server-only";
import webpush from "web-push";
import { getPushDevices, removePushDevices } from "@/lib/store/push";
import { normalizePushEndpoint } from "./subscriptions";
import { getVapidConfig } from "./vapid";

/** Ukuran paralel per gagang pengiriman — cukup kecil agar tidak membanjiri
 *  event loop, cukup besar untuk ratusan perangkat. */
const SEND_CHUNK = 25;
const PUSH_REQUEST_TIMEOUT_MS = 10_000;
const PRUNABLE_PUSH_STATUS_CODES: ReadonlySet<number> = new Set([
  400, 401, 403, 404, 410,
]);

export interface PushDispatchResult {
  skipped: boolean;
  sent: number;
  failed: number;
  pruned: number;
}

export interface PushPayload {
  /** Id notifikasi; menjadi tag agar notifikasi berbeda tidak saling menimpa. */
  id: string;
  title: string;
  body: string | null;
  url: string | null;
}

/**
 * Kirim satu notifikasi ke seluruh perangkat berlangganan. Endpoint yang sudah
 * mati (404/410) dipangkas otomatis. Dijalankan setelah pengumumannya
 * tersimpan, jadi kegagalannya tidak membatalkan apa pun.
 */
export async function dispatchPushNotification(
  payload: PushPayload,
): Promise<PushDispatchResult> {
  const vapid = await getVapidConfig();
  if (!vapid) return { skipped: true, sent: 0, failed: 0, pruned: 0 };

  try {
    webpush.setVapidDetails(vapid.subject, vapid.publicKey, vapid.privateKey);
  } catch (error) {
    console.error("[push:dispatch] konfigurasi VAPID tidak valid", {
      message: error instanceof Error ? error.message : String(error),
    });
    return { skipped: true, sent: 0, failed: 0, pruned: 0 };
  }

  const devices = await getPushDevices();
  if (devices.length === 0) {
    return { skipped: false, sent: 0, failed: 0, pruned: 0 };
  }

  const body = JSON.stringify({
    tag: payload.id,
    title: payload.title,
    body: payload.body ?? "",
    url: payload.url ?? "/",
  });

  let sent = 0;
  let failed = 0;
  const deadEndpoints: string[] = [];
  const reachable = devices.filter(({ endpoint }) => {
    if (normalizePushEndpoint(endpoint)) return true;
    failed += 1;
    deadEndpoints.push(endpoint);
    return false;
  });

  for (let offset = 0; offset < reachable.length; offset += SEND_CHUNK) {
    const chunk = reachable.slice(offset, offset + SEND_CHUNK);
    const results = await Promise.allSettled(
      chunk.map(({ endpoint, ...keys }) =>
        webpush.sendNotification(
          { endpoint, keys },
          body,
          { timeout: PUSH_REQUEST_TIMEOUT_MS },
        ),
      ),
    );
    results.forEach((result, index) => {
      if (result.status === "fulfilled") {
        sent += 1;
        return;
      }
      failed += 1;
      const status = (result.reason as { statusCode?: number } | undefined)
        ?.statusCode;
      if (status !== undefined && PRUNABLE_PUSH_STATUS_CODES.has(status)) {
        deadEndpoints.push(chunk[index]!.endpoint);
      }
    });
  }

  await removePushDevices(deadEndpoints);
  return { skipped: false, sent, failed, pruned: deadEndpoints.length };
}
