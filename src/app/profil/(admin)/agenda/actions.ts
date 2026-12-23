"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref } from "@/lib/constants";
import * as content from "@/lib/store/content";
import { attempt } from "@/lib/store/job";
import { zonedInputToDate } from "@/lib/utils/time";
import { normalizeNotificationHref } from "@/lib/utils/url";

const localDateTime = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Format waktu tidak valid");

const schema = z
  .object({
    id: z.union([z.literal(""), z.uuid()]),
    title: z.string().trim().min(1, "Judul acara wajib diisi").max(120),
    description: z.string().trim().max(1000),
    location: z.string().trim().max(120),
    url: z
      .string()
      .trim()
      .max(300)
      .refine(
        (value) => !value || normalizeNotificationHref(value) !== null,
        "Tautan harus berupa path internal atau URL HTTPS.",
      ),
    starts_local: localDateTime,
    ends_local: z.union([z.literal(""), localDateTime]),
  })
  .transform((data, context) => {
    const startsAt = zonedInputToDate(data.starts_local);
    const endsAt = data.ends_local ? zonedInputToDate(data.ends_local) : null;
    if (!startsAt) {
      context.addIssue({ code: "custom", message: "Waktu mulai tidak valid", path: ["starts_local"] });
      return z.NEVER;
    }
    if (data.ends_local && !endsAt) {
      context.addIssue({ code: "custom", message: "Waktu selesai tidak valid", path: ["ends_local"] });
      return z.NEVER;
    }
    if (endsAt && endsAt < startsAt) {
      context.addIssue({
        code: "custom",
        message: "Waktu selesai harus setelah waktu mulai",
        path: ["ends_local"],
      });
      return z.NEVER;
    }
    return { ...data, startsAt, endsAt };
  });

/** Acara terdekat tampil di Kapsul Atas semua halaman dan di beranda. */
function revalidateAgenda() {
  updateTag("events");
  updateTag("wrapped");
  revalidatePath(adminFeatureHref("agenda"));
  revalidatePath("/agenda");
  revalidatePath("/", "layout");
}

export async function saveEvent(formData: FormData): Promise<ActionResult> {
  const admin = await requireFeature("agenda");
  const parsed = schema.safeParse({
    id: formData.get("id") ?? "",
    title: formData.get("title") ?? "",
    description: formData.get("description") ?? "",
    location: formData.get("location") ?? "",
    url: formData.get("url") ?? "",
    starts_local: formData.get("starts_local") ?? "",
    ends_local: formData.get("ends_local") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };
  const { id, title, description, location, url, startsAt, endsAt } = parsed.data;
  const fallback = id ? "Gagal memperbarui acara." : "Gagal membuat acara.";
  const event: content.EventDraft = {
    title,
    description: description || null,
    location: location || null,
    url: normalizeNotificationHref(url),
    starts_at: startsAt.toISOString(),
    ends_at: endsAt?.toISOString() ?? null,
    is_published: formData.get("is_published") === "on",
  };
  const saved = await attempt("events:save", fallback, () =>
    content.saveEvent(id || null, event, admin.id),
  );
  return finishAction(saved, revalidateAgenda);
}

export async function deleteEvent(id: string): Promise<ActionResult> {
  await requireFeature("agenda");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("events:delete", "Gagal menghapus acara.", () =>
    content.deleteEvent(id),
  );
  return finishAction(deleted, revalidateAgenda);
}
