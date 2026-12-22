import "server-only";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { removeStorageObject } from "@/lib/supabase/storage";
import type { MusicTrackRow } from "@/lib/types/database";

type LibraryMatch = {
  /** `false` = kolom sidik berkas belum ada (schema.sql terbaru belum dijalankan). */
  supported: boolean;
  track: Pick<MusicTrackRow, "id" | "title" | "duration_seconds"> | null;
};

/**
 * Lagu pustaka aktif yang berkasnya sama persis. Gagal baca dianggap tidak
 * ada: akibatnya hanya satu berkas ganda, bukan lagu yang hilang.
 */
export async function findLibraryTrackByHash(contentHash: string | null): Promise<LibraryMatch> {
  if (!contentHash) return { supported: true, track: null };
  const { data, error } = await createAdminSupabase()
    .from("music_tracks")
    .select("id, title, duration_seconds")
    .eq("content_hash", contentHash)
    .eq("is_active", true)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (error) {
    const supported = !isSchemaOutdatedError(error);
    if (supported) console.error("[music:match] gagal mencari lagu yang sama", error.message);
    return { supported, track: null };
  }
  return { supported: true, track: data };
}

/** Urutan paling akhir di pustaka untuk lagu yang baru masuk. */
export async function nextMusicSortOrder(): Promise<number> {
  const { data } = await createAdminSupabase()
    .from("music_tracks")
    .select("sort_order")
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.sort_order ?? -1) + 1;
}

/** Replay finalize tidak boleh menghapus objek yang sudah dipakai sebuah lagu. */
export async function removeMusicObjectIfUnused(
  path: string,
  bucket: string = STORAGE_BUCKETS.music,
): Promise<void> {
  const { data, error } = await createAdminSupabase()
    .from("music_tracks")
    .select("id")
    .eq("storage_path", path)
    .limit(1);
  if (error) {
    console.warn("[music:cleanup] status referensi objek tidak diketahui", {
      code: error.code,
      message: error.message,
    });
    return;
  }
  if ((data ?? []).length > 0) return;
  await removeStorageObject(bucket, path);
}
