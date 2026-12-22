import "server-only";
import { createAdminSupabase } from "@/lib/supabase/admin";
import type { MusicTrackRow } from "@/lib/types/database";
import { isMissingRelationError } from "@/lib/database/errors";

/** Isi pustaka. Lagu kiriman yang belum disetujui ditinjau di Media, bukan di sini. */
export async function getAdminMusicTracks(): Promise<MusicTrackRow[]> {
  const { data, error } = await createAdminSupabase()
    .from("music_tracks")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (error) {
    if (!isMissingRelationError(error)) {
      console.error("[music:list] gagal membaca playlist", {
        code: error.code,
        message: error.message,
      });
    }
    return [];
  }
  return (data ?? []).filter((track) => !track.pending_media_id);
}
