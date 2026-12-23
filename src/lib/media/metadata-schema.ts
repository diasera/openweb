import { z } from "zod";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { MAX_MEMBER_TAGS } from "@/lib/members/tags";
import { musicUploadFields } from "@/lib/music/metadata-schema";
import { PIN_MUSIC_MAX_START_SECONDS } from "@/lib/music/pin-music";
import { zonedInputToDate } from "@/lib/utils/time";
import { MEDIA_METADATA_LIMITS } from "./metadata";

const dimension = z.number().int().positive().max(UPLOAD_LIMITS.mediaMaxDimension);

/** Satu berkas Pin yang selesai diunggah: tiketnya dan ukuran yang diukur peramban. */
export const pinUploadSchema = z.object({
  ticket: z.string().min(1).max(4096),
  width: dimension,
  height: dimension,
});

export type PinUpload = z.output<typeof pinUploadSchema>;

/** Tag anggota pilihan pengguna untuk Buat Pin dan Edit postingan. */
export const memberTagIdsSchema = z
  .array(z.uuid("Anggota yang ditandai tidak valid."))
  .max(MAX_MEMBER_TAGS, `Tandai maksimal ${MAX_MEMBER_TAGS} anggota.`);

/** Perkiraan byte JSON daftar tag terpanjang (UUID + kutip + koma). */
export const MEMBER_TAG_IDS_MAX_BYTES = MAX_MEMBER_TAGS * 40;

const musicStartSchema = z.int().min(0).max(PIN_MUSIC_MAX_START_SECONDS).default(0);

/** Musik Pin dari pustaka; `track_id: null` = lepas musik. */
export const pinMusicSchema = z.object({
  track_id: z.uuid("Lagu yang dipilih tidak valid.").nullable(),
  start_seconds: musicStartSchema,
});

export type PinMusicInput = z.input<typeof pinMusicSchema>;

/** Byte JSON pilihan musik terpanjang. */
export const PIN_MUSIC_MAX_BYTES = 128;

/** Lagu baru yang diunggah bersama kiriman Buat Pin. */
export const pinMusicUploadSchema = z.object({
  ticket: musicUploadFields.ticket,
  title: musicUploadFields.title,
  artist: musicUploadFields.artist,
  duration_seconds: musicUploadFields.duration,
  content_hash: musicUploadFields.contentHash,
  start_seconds: musicStartSchema,
});

/** Byte JSON lagu baru terpanjang: tiket (≤4 KB), judul, artis, dan sidik berkas. */
export const PIN_MUSIC_UPLOAD_MAX_BYTES = 6 * 1024;

/**
 * Field teks detail pin bersama untuk API unggah (create) dan "Edit
 * postingan". Pemanggil menambah `.nullable().optional()` sesuai bentuk
 * input masing-masing.
 */
export const mediaMetadataFields = {
  title: z
    .string()
    .trim()
    .max(MEDIA_METADATA_LIMITS.title, `Judul maksimal ${MEDIA_METADATA_LIMITS.title} karakter.`),
  category: z
    .string()
    .trim()
    .max(MEDIA_METADATA_LIMITS.category, `Kategori maksimal ${MEDIA_METADATA_LIMITS.category} karakter.`),
  caption: z
    .string()
    .trim()
    .max(MEDIA_METADATA_LIMITS.caption, `Caption maksimal ${MEDIA_METADATA_LIMITS.caption} karakter.`),
  uploader_name: z
    .string()
    .trim()
    .max(
      MEDIA_METADATA_LIMITS.uploaderName,
      `Nama pengunggah maksimal ${MEDIA_METADATA_LIMITS.uploaderName} karakter.`,
    ),
};

/** Toleransi beda jam perangkat admin untuk "tanggal momen". */
const FUTURE_TOLERANCE_MS = 5 * 60_000;

/**
 * Detail "Edit postingan" (selain susunan media): teks, kategori, pengunggah,
 * komentar, album, sorotan, dan tanggal momen di zona situs. Tanggal yang
 * sama dengan nilai awal editor tidak menimpa created_at (input menit akan
 * membuang detiknya). Hasil transform = kolom yang siap ditulis.
 */
export const mediaDetailsSchema = z
  .object({
    ...mediaMetadataFields,
    allow_comments: z.boolean(),
    album_id: z.union([z.literal(""), z.uuid("Album tidak valid.")]),
    is_pinned: z.boolean(),
    occurred_local: z.string().trim().max(32),
    occurred_initial: z.string().trim().max(32),
  })
  .transform((data, context) => {
    let createdAt: string | null = null;
    if (data.occurred_local && data.occurred_local !== data.occurred_initial) {
      const occurredAt = zonedInputToDate(data.occurred_local);
      if (!occurredAt) {
        context.addIssue({ code: "custom", message: "Tanggal momen tidak valid.", path: ["occurred_local"] });
        return z.NEVER;
      }
      if (occurredAt.getTime() > Date.now() + FUTURE_TOLERANCE_MS) {
        context.addIssue({ code: "custom", message: "Tanggal momen tidak boleh di masa depan.", path: ["occurred_local"] });
        return z.NEVER;
      }
      createdAt = occurredAt.toISOString();
    }
    return {
      title: data.title || null,
      category: data.category || null,
      caption: data.caption || null,
      uploader_name: data.uploader_name || null,
      allow_comments: data.allow_comments,
      album_id: data.album_id || null,
      is_pinned: data.is_pinned,
      created_at: createdAt,
    };
  });

export type MediaDetailsInput = z.input<typeof mediaDetailsSchema>;
export type MediaDetails = z.output<typeof mediaDetailsSchema>;
