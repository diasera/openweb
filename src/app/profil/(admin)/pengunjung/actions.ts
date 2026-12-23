"use server";

import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref } from "@/lib/constants";
import { dispatchPushNotification } from "@/lib/push/send";
import { consumeRateLimit, RATE_LIMITS, rateLimitError } from "@/lib/security/rate-limit";
import * as content from "@/lib/store/content";
import { attempt } from "@/lib/store/job";
import { setVisitorBlocked, unblockIp } from "@/lib/store/senders";
import * as visitors from "@/lib/store/visitors";
import { normalizeNotificationHref } from "@/lib/utils/url";

const notificationSchema = z.object({
  title: z.string().trim().min(1, "Judul wajib diisi").max(120),
  body: z.string().trim().max(400),
  url: z
    .string()
    .trim()
    .max(300)
    .refine(
      (value) => !value || normalizeNotificationHref(value) !== null,
      "Tautan harus berupa path internal (/blog/...) atau URL HTTPS.",
    ),
});

function revalidateVisitors() {
  revalidatePath(adminFeatureHref("pengunjung"));
}

/** Pengumuman terbaru tampil di lonceng semua halaman. */
function revalidateNotifications() {
  updateTag("notifications");
  revalidateVisitors();
  revalidatePath("/notifikasi");
  revalidatePath("/", "layout");
}

export async function sendNotification(formData: FormData): Promise<ActionResult> {
  const admin = await requireFeature("pengunjung");
  const parsed = notificationSchema.safeParse({
    title: formData.get("title") ?? "",
    body: formData.get("body") ?? "",
    url: formData.get("url") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };

  const limited = rateLimitError(
    await consumeRateLimit(RATE_LIMITS.adminBroadcast, [admin.id]),
    "Terlalu banyak pengiriman notifikasi.",
  );
  if (limited) return { error: limited };

  const { title, body, url } = parsed.data;
  const notification = { title, body: body || null, url: normalizeNotificationHref(url) };
  const added = await attempt("notifications:add", "Gagal mengirim notifikasi.", () =>
    content.addNotification(notification, admin.id),
  );
  return finishAction(added, (id) => {
    // Notifikasi sudah tersimpan; push ke semua perangkat berjalan setelah respons
    // agar admin tidak menunggu pengiriman massal (best-effort, hanya dicatat).
    after(() =>
      attempt("push:dispatch", "", () => dispatchPushNotification({ id, ...notification })),
    );
    revalidateNotifications();
  });
}

export async function deleteNotification(id: string): Promise<ActionResult> {
  await requireFeature("pengunjung");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("notifications:delete", "Gagal menghapus notifikasi.", () =>
    content.deleteNotification(id),
  );
  return finishAction(deleted, revalidateNotifications);
}

export async function deleteVisitor(id: string): Promise<ActionResult> {
  await requireFeature("pengunjung");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("visitors:delete", "Gagal menghapus data pengunjung.", () =>
    visitors.deleteVisitor(id),
  );
  return finishAction(deleted, revalidateVisitors);
}

/** Blokir hanya interaksi publik; akses dan pencatatan kunjungan tetap berjalan. */
export async function setVisitorIpBlocked(blocked: boolean, id: string): Promise<ActionResult> {
  const admin = await requireFeature("pengunjung");
  if (!isValidId(id) || typeof blocked !== "boolean") return INVALID_INPUT;
  const fallback = blocked ? "Gagal memblokir IP." : "Gagal membuka blokir IP.";
  const saved = await attempt("visitors:block", fallback, () =>
    setVisitorBlocked(id, blocked, admin.id),
  );
  return finishAction(saved, revalidateVisitors);
}

/** Buka blokir langsung dari baris `banned_ips` (mencakup IP tanpa riwayat visitors). */
export async function unbanIpById(id: string): Promise<ActionResult> {
  await requireFeature("pengunjung");
  if (!isValidId(id)) return INVALID_INPUT;
  const unblocked = await attempt("visitors:unblock", "Gagal membuka blokir IP.", () =>
    unblockIp(id),
  );
  return finishAction(unblocked, revalidateVisitors);
}
