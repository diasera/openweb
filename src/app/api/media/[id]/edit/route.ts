import { NextResponse } from "next/server";
import { z } from "zod";
import { validationErrorMessage } from "@/lib/action-result";
import { isValidId } from "@/lib/admin/guard";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { readJsonBody } from "@/lib/api/request";
import { failureResponse } from "@/lib/api/responses";
import { UPLOAD_LIMITS } from "@/lib/constants";
import {
  discardRejectedUploads,
  finalizeFailureResponse,
  finalizePinEdit,
  getMediaAdmin,
} from "@/lib/media/finalize";
import {
  mediaDetailsSchema,
  MEMBER_TAG_IDS_MAX_BYTES,
  memberTagIdsSchema,
  PIN_MUSIC_MAX_BYTES,
  pinMusicSchema,
  pinUploadSchema,
} from "@/lib/media/metadata-schema";
import { savePin } from "@/lib/media/pins";
import { revalidateMediaPages } from "@/lib/media/revalidate";

const storedUrl = z.url().max(2048);

const schema = z.object({
  /** URL sampul + slide yang dilihat editor saat dibuka (optimistic lock). */
  expected: z.array(storedUrl).min(1).max(UPLOAD_LIMITS.mediaPerPost),
  /** Susunan baru berurutan (item pertama = sampul); null = media tidak diubah. */
  items: z
    .array(z.union([z.object({ keep: storedUrl }), pinUploadSchema]))
    .min(1)
    .max(UPLOAD_LIMITS.mediaPerPost)
    .nullable(),
  details: mediaDetailsSchema,
  /** Tag anggota; tab lama yang belum dimuat ulang tidak mengirimnya (tag tetap). */
  member_ids: memberTagIdsSchema.optional(),
  /** Musik Pin; tidak dikirim = tidak berubah, `track_id: null` = lepas musik. */
  music: pinMusicSchema.optional(),
});

/** Dua daftar URL + satu tiket (≤4 KB) per item baru + detail teks + tag + musik. */
const MAX_BODY_BYTES =
  12 * 1024 +
  MEMBER_TAG_IDS_MAX_BYTES +
  PIN_MUSIC_MAX_BYTES +
  UPLOAD_LIMITS.mediaPerPost * (4608 + 2 * 2048);

/**
 * Simpan "Edit postingan" sebuah pin: susunan media (urutan, sampul, item
 * tambahan/dihapus, foto hasil editor) dan detailnya sekaligus. Byte item baru
 * sudah dikirim langsung ke Storage; di sini tiketnya diperiksa, lalu semuanya
 * disimpan dalam satu transaksi.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const admin = await getMediaAdmin();
  if (!admin) return failureResponse({ error: "Tidak diizinkan.", status: 403 });

  const { id } = await context.params;
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return failureResponse(body);
  const parsed = schema.safeParse(body.data);
  if (!parsed.success || !isValidId(id)) {
    await discardRejectedUploads(body.data, admin.id);
    const error = parsed.success
      ? "Postingan tidak valid."
      : validationErrorMessage(parsed, "Data postingan tidak valid.");
    return failureResponse({ error, status: 400 });
  }
  const { expected, items, details, member_ids: memberIds = null, music } = parsed.data;

  const uploads = (items ?? []).flatMap((item) => ("ticket" in item ? item : []));
  const finalized = await finalizePinEdit(request, uploads, admin);
  if (!finalized.ok) return finalizeFailureResponse(finalized, "simpan");

  const added = finalized.files.values();
  const saved = await savePin(id, {
    expected,
    files: items && items.map((item) => ("keep" in item ? item.keep : added.next().value!)),
    details,
    memberIds,
    music: music ? { trackId: music.track_id, startSeconds: music.start_seconds } : null,
  });
  if (!saved.ok) return failureResponse(saved);
  revalidateMediaPages(id);
  return NextResponse.json({ ok: true });
}
