import { NextResponse } from "next/server";
import { z } from "zod";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { invalidJsonResponse } from "@/lib/api/responses";
import { readJsonBody } from "@/lib/api/request";
import { UPLOAD_LIMITS } from "@/lib/constants";
import {
  cleanupRejectedMediaFinalization,
  finalizeMediaUpload,
  finalizePinMusicUpload,
  mediaFinalizeErrorResponse,
  sentMediaStatus,
} from "@/lib/media/finalize";
import {
  revalidateMediaAdminPages,
  revalidateMediaPages,
} from "@/lib/media/revalidate";
import { saveMediaRecord } from "@/lib/media/upload";
import { resolveUploaderName } from "@/lib/media/metadata";
import {
  MEMBER_TAG_IDS_MAX_BYTES,
  PIN_MUSIC_MAX_BYTES,
  PIN_MUSIC_UPLOAD_MAX_BYTES,
  mediaMetadataFields,
  memberTagIdsSchema,
  pinMusicSchema,
  pinMusicUploadSchema,
} from "@/lib/media/metadata-schema";

const dimension = z.number().int().positive().max(UPLOAD_LIMITS.mediaMaxDimension);

const schema = z.object({
  /** Item carousel berurutan; item pertama menjadi sampul pin. */
  items: z
    .array(z.object({ ticket: z.string().min(1).max(4096), width: dimension, height: dimension }))
    .min(1)
    .max(UPLOAD_LIMITS.mediaPerPost),
  title: mediaMetadataFields.title.nullable().optional(),
  category: mediaMetadataFields.category.nullable().optional(),
  caption: mediaMetadataFields.caption.nullable().optional(),
  uploader_name: mediaMetadataFields.uploader_name.nullable().optional(),
  allow_comments: z.boolean(),
  /** Tab lama yang belum dimuat ulang tidak mengirim tag. */
  member_ids: memberTagIdsSchema.optional(),
  music: pinMusicSchema.optional(),
  /** Lagu baru yang diunggah bersama pin, pengganti `music`. */
  music_upload: pinMusicUploadSchema.optional(),
});

/** Metadata kecil + tag + musik + satu tiket (≤4 KB) per item carousel. */
const MAX_BODY_BYTES =
  4 * 1024 +
  MEMBER_TAG_IDS_MAX_BYTES +
  PIN_MUSIC_MAX_BYTES +
  PIN_MUSIC_UPLOAD_MAX_BYTES +
  UPLOAD_LIMITS.mediaPerPost * 4608;

/** Tab lama yang belum dimuat ulang masih mengirim bentuk satu tiket. */
function withLegacySingleItem(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input) || "items" in input) {
    return input;
  }
  const { ticket, width, height, ...rest } = input as Record<string, unknown>;
  return { ...rest, items: [{ ticket, width, height }] };
}

/** Finalisasi metadata kecil setelah browser selesai mengirim file ke Storage. */
export async function POST(request: Request) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return invalidJsonResponse(body);
  const parsed = schema.safeParse(withLegacySingleItem(body.data));
  if (!parsed.success) {
    await cleanupRejectedMediaFinalization(body.data, { mode: "create" });
    return NextResponse.json({ error: "Data media tidak valid." }, { status: 400 });
  }
  const tokens = parsed.data.items.map((item) => item.ticket);
  const response = await save(request, tokens, parsed.data);
  if (response.status !== 409) return response;
  // Berkasnya bentrok: mungkin karena kiriman yang sama sudah tersimpan.
  const status = await sentMediaStatus(tokens);
  return status
    ? NextResponse.json({ ok: true, approved: status === "approved" })
    : response;
}

/** Periksa berkasnya, lalu simpan Pin-nya. */
async function save(
  request: Request,
  tokens: readonly string[],
  input: z.infer<typeof schema>,
): Promise<Response> {
  const finalized = await finalizeMediaUpload({ mode: "create", request, tokens });
  if (!finalized.ok) {
    return mediaFinalizeErrorResponse(finalized, "finalisasi");
  }

  const songInput = input.music_upload;
  const song = songInput
    ? await finalizePinMusicUpload(songInput.ticket, {
        source: finalized.source,
        adminId: finalized.admin?.id ?? null,
      })
    : null;
  if (song && !song.ok) {
    // Gangguan Storage menyimpan semua berkas agar kiriman bisa diulang.
    if (song.reason !== "stored-unavailable") {
      await cleanupRejectedMediaFinalization(input, { mode: "create" });
    }
    return mediaFinalizeErrorResponse(song, "finalisasi");
  }

  const approved = finalized.source === "admin";
  const { error } = await saveMediaRecord({
    items: finalized.items.map((item, index) => ({
      path: item.ticket.path,
      mediaType: item.mediaType,
      mimeType: item.mimeType,
      width: input.items[index].width,
      height: input.items[index].height,
    })),
    title: input.title || null,
    category: input.category || null,
    caption: input.caption || null,
    uploaderName: resolveUploaderName(
      input.uploader_name,
      approved ? finalized.admin?.name : null,
    ),
    allowComments: input.allow_comments,
    memberIds: input.member_ids ?? [],
    music: input.music?.track_id
      ? { trackId: input.music.track_id, startSeconds: input.music.start_seconds }
      : null,
    musicUpload:
      song && songInput
        ? {
            path: song.path,
            mimeType: song.mimeType,
            title: songInput.title,
            artist: songInput.artist,
            durationSeconds: songInput.duration_seconds,
            contentHash: songInput.content_hash,
            startSeconds: songInput.start_seconds,
          }
        : null,
    status: approved ? "approved" : "pending",
    source: approved ? "admin" : "public",
    ip: finalized.publicIp,
    reviewedBy: approved ? finalized.admin?.id ?? null : null,
  });
  if (error) {
    // Berkasnya sudah dibersihkan, jadi tiket lama tidak bisa dipakai ulang:
    // 409 membuat form mengunggah ulang saat dikirim lagi.
    return NextResponse.json({ error }, { status: 409 });
  }

  // Kiriman publik masih pending: belum ada halaman publik yang berubah, jadi
  // pengunjung anonim tidak bisa memicu invalidasi cache seluruh situs.
  if (approved) revalidateMediaPages();
  else revalidateMediaAdminPages();
  return NextResponse.json({ ok: true, approved });
}
