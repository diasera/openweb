import { NextResponse } from "next/server";
import { z } from "zod";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { invalidJsonResponse } from "@/lib/api/responses";
import { readJsonBody } from "@/lib/api/request";
import { validationErrorMessage } from "@/lib/action-result";
import { isValidId } from "@/lib/admin/guard";
import { UPLOAD_LIMITS } from "@/lib/constants";
import {
  cleanupRejectedMediaFinalization,
  finalizeMediaUpload,
  getMediaUploadAdmin,
  mediaFinalizeErrorResponse,
} from "@/lib/media/finalize";
import {
  MEMBER_TAG_IDS_MAX_BYTES,
  PIN_MUSIC_MAX_BYTES,
  mediaDetailsSchema,
  memberTagIdsSchema,
  pinMusicSchema,
} from "@/lib/media/metadata-schema";
import { revalidateMediaPages } from "@/lib/media/revalidate";
import { updateMediaPost, type MediaItemPlan } from "@/lib/media/upload";

const dimension = z.number().int().positive().max(UPLOAD_LIMITS.mediaMaxDimension);
const storedUrl = z.url().max(2048);

const schema = z.object({
  /** URL sampul + slide yang dilihat editor saat dibuka (optimistic lock). */
  expected: z.array(storedUrl).min(1).max(UPLOAD_LIMITS.mediaPerPost),
  /** Susunan baru berurutan (item pertama = sampul); null = media tidak diubah. */
  items: z
    .array(
      z.union([
        z.object({ keep: storedUrl }),
        z.object({ ticket: z.string().min(1).max(4096), width: dimension, height: dimension }),
      ]),
    )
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
 * tambahan/dihapus, foto hasil editor) dan detailnya sekaligus. Byte item
 * baru sudah dikirim langsung ke Storage; route ini memverifikasi tiketnya
 * lalu menulis semuanya dalam satu transaksi.
 */
export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const admin = await getMediaUploadAdmin();
  if (!admin) {
    return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
  }

  const { id } = await context.params;
  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return invalidJsonResponse(body);
  const parsed = schema.safeParse(body.data);
  if (!parsed.success || !isValidId(id)) {
    await cleanupRejectedMediaFinalization(body.data, {
      mode: "edit",
      adminId: admin.id,
    });
    return NextResponse.json(
      {
        error: parsed.success
          ? "Postingan tidak valid."
          : validationErrorMessage(parsed, "Data postingan tidak valid."),
      },
      { status: 400 },
    );
  }

  const uploads = (parsed.data.items ?? []).flatMap((item) => ("ticket" in item ? [item] : []));
  const finalized = await finalizeMediaUpload({
    mode: "edit",
    request,
    tokens: uploads.map((item) => item.ticket),
    admin,
  });
  if (!finalized.ok) {
    return mediaFinalizeErrorResponse(finalized, "simpan");
  }

  let uploadIndex = 0;
  const items: MediaItemPlan[] | null =
    parsed.data.items?.map((item) => {
      if ("keep" in item) return { keep: item.keep };
      const upload = finalized.items[uploadIndex++];
      return {
        upload: {
          path: upload.ticket.path,
          mediaType: upload.mediaType,
          mimeType: upload.mimeType,
          width: item.width,
          height: item.height,
        },
      };
    }) ?? null;

  const saved = await updateMediaPost({
    id,
    expected: parsed.data.expected,
    items,
    details: parsed.data.details,
    memberIds: parsed.data.member_ids ?? null,
    music: parsed.data.music
      ? { trackId: parsed.data.music.track_id, startSeconds: parsed.data.music.start_seconds }
      : null,
  });
  if (saved.error) {
    return NextResponse.json(
      { error: saved.error },
      { status: saved.status ?? 409 },
    );
  }

  revalidateMediaPages(id);
  return NextResponse.json({ ok: true });
}
