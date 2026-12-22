import { z } from "zod";
import { MUSIC_TEXT_MAX } from "./pin-music";

/**
 * Field satu lagu yang baru diunggah, dipakai bersama oleh menu Musik admin
 * dan lagu kiriman di Buat Pin.
 */
export const musicUploadFields = {
  ticket: z.string().min(1).max(4096),
  title: z.string().trim().min(1, "Judul lagu wajib diisi.").max(MUSIC_TEXT_MAX),
  artist: z.string().trim().max(MUSIC_TEXT_MAX),
  duration: z.int().min(0).max(86_400).nullable(),
  /** SHA-256 berkas dari peramban; hanya untuk mencegah berkas ganda. */
  contentHash: z
    .string()
    .regex(/^[0-9a-f]{64}$/, "Sidik berkas tidak valid.")
    .nullable()
    .default(null),
};
