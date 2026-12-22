import "server-only";
import type { ActionResult } from "@/lib/action-result";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { checkedMutation } from "@/lib/database/mutation";
import {
  findLibraryTrackByHash,
  nextMusicSortOrder,
  removeMusicObjectIfUnused,
} from "@/lib/music/library";
import { clampMusicStart } from "@/lib/music/pin-music";
import { createAdminSupabase } from "@/lib/supabase/admin";
import {
  getStoragePublicUrl,
  moveStorageObject,
  removeStorageObject,
} from "@/lib/supabase/storage";
import type { MusicTrackRow } from "@/lib/types/database";
import { revalidateMusicLibrary } from "./revalidate";

export type PinMusicSelection = {
  trackId: string | null;
  startSeconds: number;
};

/** Lagu baru yang berkasnya sudah diverifikasi di inbox privat. */
export type UploadedPinMusic = {
  path: string;
  mimeType: string;
  title: string;
  artist: string;
  durationSeconds: number | null;
  contentHash: string | null;
  startSeconds: number;
};

/** Tulis lagu dan titik mulai pada sebuah Pin; `false` bila gagal. */
async function linkMediaMusic(
  mediaId: string,
  trackId: string | null,
  startSeconds: number,
): Promise<boolean> {
  const { error } = await createAdminSupabase()
    .from("media")
    .update({ music_track_id: trackId, music_start_seconds: startSeconds })
    .eq("id", mediaId);
  if (error) console.error("[media:music] gagal menyimpan musik pin", error.message);
  return !error;
}

type PendingMusic = Pick<MusicTrackRow, "id" | "storage_path" | "content_hash">;

/**
 * Lagu kiriman yang masih menunggu bersama Pin ini. Sebelum schema.sql
 * terbaru memang belum ada; kegagalan lain membuat pemanggil berhenti.
 */
export async function getPendingMusic(
  mediaId: string,
): Promise<{ ok: true; track: PendingMusic | null } | { ok: false }> {
  const { data, error } = await createAdminSupabase()
    .from("music_tracks")
    .select("id, storage_path, content_hash")
    .eq("pending_media_id", mediaId)
    .maybeSingle();
  if (!error) return { ok: true, track: data };
  if (isSchemaOutdatedError(error)) return { ok: true, track: null };
  console.error("[media:music] gagal membaca lagu kiriman", error.message);
  return { ok: false };
}

/** Hapus berkas lagu kiriman dari inbox privat (best-effort). */
export async function removePendingMusicObject(track: PendingMusic): Promise<void> {
  await removeStorageObject(STORAGE_BUCKETS.musicInbox, track.storage_path);
}

/** Buang lagu kiriman yang diganti atau dilepas admin; `false` bila gagal. */
async function discardPendingMusic(mediaId: string): Promise<boolean> {
  const pending = await getPendingMusic(mediaId);
  if (!pending.ok) return false;
  if (!pending.track) return true;
  const { error } = await createAdminSupabase()
    .from("music_tracks")
    .delete()
    .eq("id", pending.track.id)
    .eq("pending_media_id", mediaId);
  if (error) {
    console.error("[media:music] gagal membuang lagu kiriman", error.message);
    return false;
  }
  await removePendingMusicObject(pending.track);
  return true;
}

/**
 * Pasang atau lepas musik sebuah Pin. Lagu harus aktif di pustaka atau lagu
 * kiriman milik Pin itu sendiri; titik mulai dirapikan terhadap durasi lagu.
 * Lagu yang tidak ditemukan atau disembunyikan tidak mengubah musik yang ada.
 * Kegagalan hanya dicatat: Pin tetap tersimpan, sama seperti tag anggota.
 */
export async function setMediaMusic(
  mediaId: string,
  selection: PinMusicSelection,
): Promise<void> {
  let track: MusicTrackRow | null = null;
  if (selection.trackId) {
    // `*` agar tetap terbaca sebelum kolom pending_media_id ditambahkan.
    const { data, error } = await createAdminSupabase()
      .from("music_tracks")
      .select("*")
      .eq("id", selection.trackId)
      .maybeSingle();
    if (error) {
      console.error("[media:music] gagal membaca lagu", error.message);
      return;
    }
    if (!data || (!data.is_active && data.pending_media_id !== mediaId)) return;
    track = data;
  }
  if (track?.pending_media_id !== mediaId && !(await discardPendingMusic(mediaId))) return;
  await linkMediaMusic(
    mediaId,
    track?.id ?? null,
    track ? clampMusicStart(selection.startSeconds, track.duration_seconds) : 0,
  );
}

/**
 * Masukkan lagu kiriman ke pustaka sebagai lagu khusus Pin. Dipanggil sebelum
 * Pin tayang; tanpa lagu kiriman tidak melakukan apa pun, jadi aman diulang.
 * Berkas yang sudah ada di pustaka tidak disimpan dua kali.
 */
export async function publishPendingMusic(mediaId: string): Promise<ActionResult> {
  const pending = await getPendingMusic(mediaId);
  if (!pending.ok) return { error: "Gagal membaca lagu kiriman. Coba lagi." };
  const { track } = pending;
  if (!track) return {};

  const { track: twin } = await findLibraryTrackByHash(track.content_hash ?? null);
  if (twin) {
    const { error } = await createAdminSupabase()
      .from("media")
      .update({ music_track_id: twin.id })
      .eq("id", mediaId);
    if (error) return { error: "Lagu tidak dapat dipasang. Coba lagi." };
    await discardPendingMusic(mediaId);
    return {};
  }

  const { music, musicInbox } = STORAGE_BUCKETS;
  if (!(await moveStorageObject(musicInbox, music, track.storage_path))) {
    return { error: "Lagu tidak dapat dipublikasikan. Coba lagi." };
  }
  const saved = await checkedMutation(
    "music.publish",
    "Lagu tidak dapat dipublikasikan. Coba lagi.",
    createAdminSupabase()
      .from("music_tracks")
      .update({
        pending_media_id: null,
        is_active: true,
        in_playlist: false,
        sort_order: await nextMusicSortOrder(),
      })
      .eq("id", track.id)
      .eq("pending_media_id", mediaId)
      .select("id")
      .maybeSingle(),
  );
  if (!saved.ok) {
    // Admin lain mungkin menyetujui bersamaan: berkasnya hanya ditarik kembali
    // bila barisnya memang masih menunggu.
    const latest = await getPendingMusic(mediaId);
    if (latest.ok && !latest.track) return {};
    await moveStorageObject(music, musicInbox, track.storage_path);
    return { error: saved.error };
  }
  revalidateMusicLibrary();
  return {};
}

/**
 * Simpan lagu yang diunggah bersama Pin baru lalu pasang pada Pin itu. Lagu
 * menunggu privat sampai Pin disetujui; `publish` untuk Pin admin yang
 * langsung tayang. Pemanggil membatalkan Pin bila hasilnya error.
 */
export async function attachUploadedMusic(
  mediaId: string,
  upload: UploadedPinMusic,
  options: { publish: boolean; createdBy: string | null },
): Promise<ActionResult> {
  const linkFailed = { error: "Gagal memasang lagu pada pin. Coba lagi." };
  const { track: twin } = await findLibraryTrackByHash(upload.contentHash);
  if (twin) {
    const start = clampMusicStart(upload.startSeconds, twin.duration_seconds);
    if (!(await linkMediaMusic(mediaId, twin.id, start))) return linkFailed;
    await removeMusicObjectIfUnused(upload.path, STORAGE_BUCKETS.musicInbox);
    return {};
  }

  const saved = await checkedMutation(
    "music.create-pending",
    "Gagal menyimpan lagu.",
    createAdminSupabase()
      .from("music_tracks")
      .insert({
        title: upload.title,
        artist: upload.artist || null,
        audio_url: getStoragePublicUrl(STORAGE_BUCKETS.music, upload.path),
        mime_type: upload.mimeType,
        storage_path: upload.path,
        duration_seconds: upload.durationSeconds,
        content_hash: upload.contentHash,
        is_active: false,
        in_playlist: false,
        pending_media_id: mediaId,
        created_by: options.createdBy,
      })
      .select("id")
      .maybeSingle(),
    { duplicateMessage: "Tiket unggahan ini sudah digunakan." },
  );
  if (!saved.ok) return { error: saved.error };
  const start = clampMusicStart(upload.startSeconds, upload.durationSeconds);
  if (!(await linkMediaMusic(mediaId, saved.data.id, start))) return linkFailed;
  return options.publish ? publishPendingMusic(mediaId) : {};
}
