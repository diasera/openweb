import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { clampMusicStart } from "@/lib/music/pin-music";

export type PinMusicSelection = {
  trackId: string | null;
  startSeconds: number;
};

/**
 * Pasang atau lepas musik sebuah Pin. Lagu harus ada di pustaka dan aktif;
 * titik mulai dirapikan terhadap durasi lagu. Lagu yang tidak ditemukan atau
 * disembunyikan tidak mengubah musik yang ada. Kegagalan hanya dicatat: Pin
 * tetap tersimpan, sama seperti tag anggota.
 */
export async function setMediaMusic(
  mediaId: string,
  selection: PinMusicSelection,
): Promise<void> {
  const sb = createAdminSupabase();
  let trackId: string | null = null;
  let startSeconds = 0;
  if (selection.trackId) {
    const { data: track, error } = await sb
      .from("music_tracks")
      .select("id, duration_seconds")
      .eq("id", selection.trackId)
      .eq("is_active", true)
      .maybeSingle();
    if (error) {
      console.error("[media:music] gagal membaca lagu", error.message);
      return;
    }
    if (!track) return;
    trackId = track.id;
    startSeconds = clampMusicStart(selection.startSeconds, track.duration_seconds);
  }
  const { error } = await sb
    .from("media")
    .update({ music_track_id: trackId, music_start_seconds: startSeconds })
    .eq("id", mediaId);
  if (error) console.error("[media:music] gagal menyimpan musik pin", error.message);
}
