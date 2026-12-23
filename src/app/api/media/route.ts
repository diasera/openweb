import { NextResponse } from "next/server";
import { z } from "zod";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { readJsonBody } from "@/lib/api/request";
import { failureResponse } from "@/lib/api/responses";
import { UPLOAD_LIMITS } from "@/lib/constants";
import {
  discardRejectedUploads,
  finalizeFailureResponse,
  finalizeNewPin,
  finalizePinSong,
  sentPinStatus,
} from "@/lib/media/finalize";
import { songFileUrl } from "@/lib/media/files";
import { resolveUploaderName } from "@/lib/media/metadata";
import {
  mediaMetadataFields,
  MEMBER_TAG_IDS_MAX_BYTES,
  memberTagIdsSchema,
  PIN_MUSIC_MAX_BYTES,
  PIN_MUSIC_UPLOAD_MAX_BYTES,
  pinMusicSchema,
  pinMusicUploadSchema,
  pinUploadSchema,
} from "@/lib/media/metadata-schema";
import { createPin } from "@/lib/media/pins";
import { revalidateMediaAdminPages, revalidateMediaPages } from "@/lib/media/revalidate";
import { attempt } from "@/lib/store/job";
import type { NewPin } from "@/lib/store/pins";

const schema = z.object({
  /** Item carousel berurutan; item pertama menjadi sampul pin. */
  items: z.array(pinUploadSchema).min(1).max(UPLOAD_LIMITS.mediaPerPost),
  title: mediaMetadataFields.title.nullish(),
  category: mediaMetadataFields.category.nullish(),
  caption: mediaMetadataFields.caption.nullish(),
  uploader_name: mediaMetadataFields.uploader_name.nullish(),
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
function asCarousel(input: unknown): unknown {
  if (!input || typeof input !== "object" || Array.isArray(input) || "items" in input) {
    return input;
  }
  const { ticket, width, height, ...rest } = input as Record<string, unknown>;
  return { ...rest, items: [{ ticket, width, height }] };
}

/** Simpan Pin setelah peramban selesai mengirim berkasnya ke Storage. */
export async function POST(request: Request) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const body = await readJsonBody(request, MAX_BODY_BYTES);
  if (!body.ok) return failureResponse(body);
  const parsed = schema.safeParse(asCarousel(body.data));
  if (!parsed.success) {
    await discardRejectedUploads(body.data);
    return failureResponse({ error: "Data media tidak valid.", status: 400 });
  }
  const response = await save(request, body.data, parsed.data);
  if (response.status !== 409) return response;
  // Berkasnya bentrok: mungkin karena kiriman yang sama sudah tersimpan.
  const sent = await attempt("media:repeat", "", () => sentPinStatus(parsed.data.items));
  return sent.ok && sent.data
    ? NextResponse.json({ ok: true, approved: sent.data === "approved" })
    : response;
}

/** Periksa berkasnya, lalu simpan Pin-nya. */
async function save(
  request: Request,
  body: unknown,
  { items, music: choice, music_upload: upload, ...input }: z.infer<typeof schema>,
): Promise<Response> {
  const finalized = await finalizeNewPin(request, items);
  if (!finalized.ok) return finalizeFailureResponse(finalized, "finalisasi");
  const { files, admin, ip } = finalized;

  let music: NewPin["music"] = choice?.track_id
    ? { trackId: choice.track_id, startSeconds: choice.start_seconds }
    : null;
  if (upload) {
    const song = await finalizePinSong(upload.ticket, admin);
    if (!song.ok) {
      // Gangguan Storage menyimpan semua berkas agar kiriman bisa diulang.
      if (song.reason !== "stored-unavailable") await discardRejectedUploads(body);
      return finalizeFailureResponse(song, "finalisasi");
    }
    music = {
      title: upload.title,
      artist: upload.artist || null,
      path: song.path,
      url: songFileUrl(song.path),
      mimeType: song.mimeType,
      durationSeconds: upload.duration_seconds,
      contentHash: upload.content_hash,
      startSeconds: upload.start_seconds,
    };
  }

  const created = await createPin({
    files,
    details: {
      title: input.title || null,
      category: input.category || null,
      caption: input.caption || null,
      uploader_name: resolveUploaderName(input.uploader_name, admin?.name),
      allow_comments: input.allow_comments,
    },
    memberIds: input.member_ids ?? [],
    music,
    ip,
    adminId: admin?.id ?? null,
  });
  if (!created.ok) return failureResponse(created);

  // Kiriman publik masih pending: belum ada halaman publik yang berubah, jadi
  // pengunjung anonim tidak bisa memicu invalidasi cache seluruh situs.
  const { approved } = created.data;
  if (approved) revalidateMediaPages();
  else revalidateMediaAdminPages();
  return NextResponse.json({ ok: true, approved });
}
