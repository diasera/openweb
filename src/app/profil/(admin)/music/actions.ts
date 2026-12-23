"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isOneOf, isValidId } from "@/lib/admin/guard";
import { requireFeature } from "@/lib/auth";
import { adminFeatureHref, STORAGE_BUCKETS } from "@/lib/constants";
import { removeUnusedFiles, songFileUrl } from "@/lib/media/files";
import { musicUploadFields } from "@/lib/music/metadata-schema";
import { attempt } from "@/lib/store/job";
import * as songs from "@/lib/store/songs";
import { finalizeStoredUpload } from "@/lib/uploads/finalize";
import { type UploadTicketPayload, verifyUploadTicket } from "@/lib/uploads/ticket";

const createSchema = z.object({
  ticket: musicUploadFields.ticket,
  title: musicUploadFields.title,
  artist: musicUploadFields.artist,
  durationSeconds: musicUploadFields.duration,
  contentHash: musicUploadFields.contentHash,
});

const ticketOnlySchema = createSchema.pick({ ticket: true });

/** Edit teks lagu memakai aturan judul/artis yang sama dengan unggah. */
const updateSchema = createSchema
  .pick({ title: true, artist: true })
  .extend({ id: z.uuid("ID lagu tidak valid") });

const removeUpload = ({ path }: UploadTicketPayload) =>
  removeUnusedFiles({ urls: [], song: path });

/** Objek audio dari tiket yang ditolak dihapus agar tidak menjadi yatim di bucket. */
async function discardRejectedUpload(input: unknown, adminId: string) {
  const candidate = ticketOnlySchema.safeParse(input);
  const ticket = candidate.success ? await verifyUploadTicket(candidate.data.ticket) : null;
  if (ticket?.kind === "music" && ticket.adminId === adminId) await removeUpload(ticket);
}

/** Playlist dibaca root layout (pemutar global) lewat tag cache "music". */
function refreshMusic() {
  updateTag("music");
  revalidatePath(adminFeatureHref("music"));
  revalidatePath("/", "layout");
}

export async function finalizeMusicUpload(
  input: z.input<typeof createSchema>,
): Promise<ActionResult> {
  const admin = await requireFeature("music");
  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    await discardRejectedUpload(input, admin.id);
    return { error: validationErrorMessage(parsed, "Data lagu tidak valid.") };
  }
  const { ticket: token, artist, ...details } = parsed.data;
  const finalized = await finalizeStoredUpload({
    token,
    kind: "music",
    bucket: STORAGE_BUCKETS.music,
    acceptTicket: (ticket) => ticket.source === "admin" && ticket.adminId === admin.id,
    cleanup: removeUpload,
  });
  if (!finalized.ok) {
    if (finalized.reason === "invalid-ticket") {
      return { error: "Tiket unggahan audio tidak valid." };
    }
    if (finalized.reason === "invalid-descriptor") {
      return { error: finalized.policy.ok ? "File audio tidak valid." : finalized.policy.error };
    }
    return {
      error:
        finalized.reason === "stored-invalid"
          ? "Unggahan audio belum lengkap atau formatnya berubah. Silakan coba lagi."
          : "Penyimpanan belum dapat memverifikasi audio. Coba finalisasi lagi.",
    };
  }

  const { ticket, mimeType } = finalized;
  const song = { ...details, artist: artist || null, path: ticket.path, mimeType };
  const added = await attempt("music:add", "Gagal menyimpan lagu.", () =>
    songs.addSong({ ...song, url: songFileUrl(ticket.path) }, admin.id),
  );
  // Gangguan sesaat menyimpan berkasnya: formulir mengirim ulang tiket yang sama.
  if (!added.ok && added.status < 500) await removeUpload(ticket);
  return finishAction(added, refreshMusic);
}

/** Perbaiki judul/artis lagu tanpa mengunggah ulang audionya. */
export async function updateMusicTrack(formData: FormData): Promise<ActionResult> {
  await requireFeature("music");
  const parsed = updateSchema.safeParse({
    id: formData.get("id") ?? "",
    title: formData.get("title") ?? "",
    artist: formData.get("artist") ?? "",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed, "Data lagu tidak valid.") };
  const { id, title, artist } = parsed.data;
  const saved = await attempt("music:rename", "Gagal menyimpan lagu.", () =>
    songs.renameSong(id, title, artist || null),
  );
  return finishAction(saved, refreshMusic);
}

/**
 * Sakelar lagu: `is_active` = terlihat pengunjung (playlist dan Pin),
 * `in_playlist` = ikut playlist latar situs atau hanya dipakai Pin.
 */
export async function toggleMusicTrack(
  id: string,
  field: "is_active" | "in_playlist" = "is_active",
): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id) || !isOneOf(field, ["is_active", "in_playlist"])) return INVALID_INPUT;
  const saved = await attempt("music:toggle", "Gagal mengubah status lagu.", () =>
    songs.toggleSong(id, field),
  );
  return finishAction(saved, refreshMusic);
}

export async function moveMusicTrack(id: string, delta: -1 | 1): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id) || (delta !== -1 && delta !== 1)) return INVALID_INPUT;
  const moved = await attempt("music:move", "Gagal mengubah urutan lagu.", () =>
    songs.moveSong(id, delta),
  );
  return finishAction(moved, refreshMusic);
}

export async function deleteMusicTrack(id: string): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("music:delete", "Gagal menghapus lagu.", () =>
    songs.deleteSong(id),
  );
  if (deleted.ok) await removeUnusedFiles({ urls: [], song: deleted.data });
  return finishAction(deleted, refreshMusic);
}
