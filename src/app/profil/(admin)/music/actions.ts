"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requireFeature } from "@/lib/auth";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { adminFeatureHref, STORAGE_BUCKETS } from "@/lib/constants";
import { checkedMutation } from "@/lib/database/mutation";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { getStoragePublicUrl, removeStorageObject } from "@/lib/supabase/storage";
import { finalizeStoredUpload } from "@/lib/uploads/finalize";
import { verifyUploadTicket } from "@/lib/uploads/ticket";
import { INVALID_INPUT, isValidId } from "@/lib/admin/guard";
import {
  validationErrorMessage,
  type ActionResult,
} from "@/lib/action-result";
import { findLibraryTrackByHash, removeMusicObjectIfUnused } from "@/lib/music/library";
import { musicUploadFields } from "@/lib/music/metadata-schema";

const createSchema = z.object({
  ticket: musicUploadFields.ticket,
  title: musicUploadFields.title,
  artist: musicUploadFields.artist,
  durationSeconds: musicUploadFields.duration,
  contentHash: musicUploadFields.contentHash,
  sortOrder: z.number().int().min(-100000).max(100000),
});

const ticketOnlySchema = createSchema.pick({ ticket: true });

/** Edit teks lagu memakai aturan judul/artis yang sama dengan unggah. */
const updateSchema = createSchema
  .pick({ title: true, artist: true })
  .extend({ id: z.uuid("ID lagu tidak valid") });

/** Objek audio dari tiket yang ditolak dihapus agar tidak menjadi yatim di bucket. */
async function cleanupRejectedMusicUpload(input: unknown, adminId: string) {
  const candidate = ticketOnlySchema.safeParse(input);
  if (!candidate.success) return;
  const ticket = await verifyUploadTicket(candidate.data.ticket);
  if (
    ticket?.kind === "music" &&
    ticket.bucket === STORAGE_BUCKETS.music &&
    ticket.source === "admin" &&
    ticket.adminId === adminId
  ) {
    await removeMusicObjectIfUnused(ticket.path);
  }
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
    await cleanupRejectedMusicUpload(input, admin.id);
    return { error: validationErrorMessage(parsed, "Data lagu tidak valid.") };
  }
  const finalized = await finalizeStoredUpload({
    token: parsed.data.ticket,
    kind: "music",
    bucket: STORAGE_BUCKETS.music,
    acceptTicket: (ticket) => ticket.source === "admin" && ticket.adminId === admin.id,
    cleanup: async (ticket) => removeMusicObjectIfUnused(ticket.path),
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

  const { contentHash } = parsed.data;
  const { track: twin, supported } = await findLibraryTrackByHash(contentHash);
  if (twin) {
    await removeMusicObjectIfUnused(finalized.ticket.path);
    return { error: `Berkas ini sudah ada di pustaka sebagai “${twin.title}”.` };
  }

  const saved = await checkedMutation(
    "music.create",
    "Gagal menyimpan lagu.",
    createAdminSupabase()
      .from("music_tracks")
      .insert({
        title: parsed.data.title,
        artist: parsed.data.artist || null,
        audio_url: getStoragePublicUrl(finalized.ticket.bucket, finalized.ticket.path),
        mime_type: finalized.mimeType,
        storage_path: finalized.ticket.path,
        duration_seconds: parsed.data.durationSeconds,
        // Kolomnya belum ada sebelum schema.sql terbaru dijalankan.
        ...(supported && contentHash ? { content_hash: contentHash } : {}),
        sort_order: parsed.data.sortOrder,
        is_active: true,
        created_by: admin.id,
      })
      .select("id")
      .maybeSingle(),
    { duplicateMessage: "Tiket unggahan audio ini sudah digunakan." },
  );
  if (!saved.ok) {
    await removeMusicObjectIfUnused(finalized.ticket.path);
    return { error: saved.error };
  }
  refreshMusic();
  return {};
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
  const saved = await checkedMutation(
    "music.update",
    "Gagal menyimpan lagu.",
    createAdminSupabase()
      .from("music_tracks")
      .update({ title: parsed.data.title, artist: parsed.data.artist || null })
      .eq("id", parsed.data.id)
      .select("id")
      .maybeSingle(),
    { notFoundMessage: "Lagu tidak ditemukan. Muat ulang halaman." },
  );
  if (!saved.ok) return { error: saved.error };
  refreshMusic();
  return {};
}

const TOGGLE_FIELDS = ["is_active", "in_playlist"] as const;
type MusicToggleField = (typeof TOGGLE_FIELDS)[number];

/**
 * Sakelar lagu: `is_active` = terlihat pengunjung (playlist dan Pin),
 * `in_playlist` = ikut playlist latar situs atau hanya dipakai Pin.
 */
export async function toggleMusicTrack(
  id: string,
  field: MusicToggleField = "is_active",
): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id) || !TOGGLE_FIELDS.includes(field)) return INVALID_INPUT;
  const sb = createAdminSupabase();
  const current = await checkedMutation(
    "music.load-toggle",
    "Gagal membaca lagu.",
    sb.from("music_tracks").select("*").eq("id", id).maybeSingle(),
  );
  if (!current.ok) return { error: current.error };
  const patch =
    field === "in_playlist"
      ? { in_playlist: current.data.in_playlist === false }
      : { is_active: !current.data.is_active };
  const saved = await checkedMutation(
    "music.toggle",
    "Gagal mengubah status lagu.",
    sb.from("music_tracks").update(patch).eq("id", id).select("id").maybeSingle(),
  );
  if (!saved.ok) return { error: saved.error };
  refreshMusic();
  return {};
}

export async function moveMusicTrack(id: string, delta: -1 | 1): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id) || (delta !== -1 && delta !== 1)) return INVALID_INPUT;
  const sb = createAdminSupabase();
  const { error: rpcError } = await sb.rpc("reorder_music_track", {
    p_track_id: id,
    p_delta: delta,
  });
  if (!rpcError) {
    refreshMusic();
    return {};
  }
  if (!isSchemaOutdatedError(rpcError)) {
    console.error("[music.reorder]", rpcError.message);
    return { error: "Gagal mengubah urutan lagu." };
  }

  // Cadangan bila instalasi belum menjalankan schema.sql terbaru.
  const { data: tracks, error } = await sb
    .from("music_tracks")
    .select("id, sort_order")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) return { error: "Gagal membaca urutan lagu." };
  const ordered = [...(tracks ?? [])];
  const currentIndex = ordered.findIndex((track) => track.id === id);
  const targetIndex = currentIndex + delta;
  if (currentIndex < 0 || targetIndex < 0 || targetIndex >= ordered.length) return {};
  [ordered[currentIndex], ordered[targetIndex]] = [ordered[targetIndex]!, ordered[currentIndex]!];

  for (const [index, track] of ordered.entries()) {
    if (track.sort_order === index) continue;
    const saved = await checkedMutation(
      "music.order",
      "Gagal mengubah urutan lagu.",
      sb.from("music_tracks").update({ sort_order: index }).eq("id", track.id).select("id").maybeSingle(),
    );
    if (!saved.ok) return { error: saved.error };
  }
  refreshMusic();
  return {};
}

export async function deleteMusicTrack(id: string): Promise<ActionResult> {
  await requireFeature("music");
  if (!isValidId(id)) return INVALID_INPUT;
  const sb = createAdminSupabase();
  const current = await checkedMutation(
    "music.load-delete",
    "Gagal membaca lagu.",
    sb.from("music_tracks").select("id, storage_path").eq("id", id).maybeSingle(),
  );
  if (!current.ok) return { error: current.error };
  const deleted = await checkedMutation(
    "music.delete",
    "Gagal menghapus lagu.",
    sb.from("music_tracks").delete().eq("id", id).select("id").maybeSingle(),
  );
  if (!deleted.ok) return { error: deleted.error };
  await removeStorageObject(STORAGE_BUCKETS.music, current.data.storage_path);
  refreshMusic();
  return {};
}
