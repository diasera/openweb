import "server-only";
import {
  canonicalMimeForFormat,
  cleanMime,
  headerMatchesFormat,
  inspectMediaHeader,
  type MediaFormatDefinition,
} from "@/lib/media-formats";
import { fileInfo, readFileStart } from "@/lib/storage";
import type { UploadTicketPayload } from "./ticket";

/** Cukup untuk mengenali semua format yang diterima. */
const START_BYTES = 64 * 1024;

type UploadCheck =
  | { ok: true; mimeType: string }
  /** `invalid` = bukan berkas yang diizinkan; `unavailable` = belum bisa dipastikan. */
  | { ok: false; reason: "invalid" | "unavailable" };

/**
 * Cocokkan berkas yang benar-benar tersimpan dengan izin di tiketnya: ukuran,
 * jenis, lalu isi awalnya, karena nama dan jenis berkas bisa dipalsukan.
 */
export async function verifyUpload(
  { bucket, path, size, mime }: UploadTicketPayload,
  format: MediaFormatDefinition,
): Promise<UploadCheck> {
  const [info, start] = await Promise.allSettled([
    fileInfo(bucket, path),
    readFileStart(bucket, path, START_BYTES),
  ]);
  if (
    info.status === "fulfilled" &&
    (info.value?.size !== size || cleanMime(info.value.mimeType) !== cleanMime(mime))
  ) {
    return { ok: false, reason: "invalid" };
  }
  const failure = [info, start].find((result) => result.status === "rejected");
  if (failure) {
    const { reason } = failure;
    console.warn("[uploads:verify] berkas belum bisa diperiksa", {
      bucket,
      message: reason instanceof Error ? reason.message : String(reason),
    });
    return { ok: false, reason: "unavailable" };
  }
  const matches =
    start.status === "fulfilled" &&
    start.value !== null &&
    headerMatchesFormat(format, inspectMediaHeader(start.value));
  return matches
    ? { ok: true, mimeType: canonicalMimeForFormat(format) }
    : { ok: false, reason: "invalid" };
}
