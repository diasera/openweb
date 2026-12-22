import "server-only";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { getSignedReadUrls } from "@/lib/supabase/storage";
import { readableMediaUrls } from "@/lib/media/upload";
import { isSchemaOutdatedError } from "@/lib/database/errors";
import {
  composeMediaSlides,
  PUBLIC_MEDIA_SLIDE_COLUMNS,
  type MediaSlide,
  type StoredMediaSource,
} from "@/lib/media/slides";
import type { PinMusic } from "@/lib/music/types";
import type { MediaRow, MediaSlideRow, MediaStatus, MemberRow } from "@/lib/types/database";
import { isUuid } from "@/lib/utils/id";
import { pageBounds, toPaged, type Paged } from "./paging";

export type MediaFilter = "pending" | "approved" | "rejected" | "all";

const ADMIN_MEDIA_PAGE_SIZE = 48;

export type AdminTaggedMember = Pick<MemberRow, "id" | "name">;

/**
 * Tag anggota per pin untuk moderasi dan Edit postingan, termasuk pin yang
 * belum disetujui. Gagal baca tidak menjatuhkan halaman: moderasi tetap jalan
 * dan kesalahannya tercatat di log server.
 */
async function getAdminMemberTags(
  mediaIds: readonly string[],
): Promise<Map<string, AdminTaggedMember[]>> {
  const byMedia = new Map<string, AdminTaggedMember[]>();
  if (mediaIds.length === 0) return byMedia;
  const sb = createAdminSupabase();
  const { data: tags, error } = await sb
    .from("member_mentions")
    .select("media_id, member_id")
    .in("media_id", [...mediaIds]);
  if (error || !tags || tags.length === 0) {
    if (error) console.error("[admin:media-tags] gagal membaca tag", error.message);
    return byMedia;
  }
  const { data: members, error: memberError } = await sb
    .from("members")
    .select("id, name")
    .in("id", [...new Set(tags.map((tag) => tag.member_id))])
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  if (memberError) {
    console.error("[admin:media-tags] gagal membaca anggota", memberError.message);
    return byMedia;
  }
  for (const member of members ?? []) {
    for (const tag of tags) {
      if (tag.member_id !== member.id || !tag.media_id) continue;
      byMedia.set(tag.media_id, [...(byMedia.get(tag.media_id) ?? []), member]);
    }
  }
  return byMedia;
}

/** `awaitingReview` = lagu kiriman baru yang masuk pustaka bila pinnya disetujui. */
export type AdminPinMusic = PinMusic & { awaitingReview: boolean };

/**
 * Musik per pin untuk moderasi dan Edit postingan, termasuk pin pending, lagu
 * yang disembunyikan, dan lagu kiriman (lewat signed URL inbox privat). Skema
 * lama (kolom belum ada) = tanpa musik.
 */
async function getAdminPinMusic(
  mediaIds: readonly string[],
): Promise<Map<string, AdminPinMusic>> {
  const byMedia = new Map<string, AdminPinMusic>();
  if (mediaIds.length === 0) return byMedia;
  const sb = createAdminSupabase();
  const { data: rows, error } = await sb
    .from("media")
    .select("id, music_track_id, music_start_seconds")
    .in("id", [...mediaIds])
    .not("music_track_id", "is", null);
  if (error || !rows || rows.length === 0) {
    if (error && !isSchemaOutdatedError(error)) {
      console.error("[admin:media-music] gagal membaca musik pin", error.message);
    }
    return byMedia;
  }
  const { data: tracks, error: trackError } = await sb
    .from("music_tracks")
    .select("*")
    .in("id", [...new Set(rows.flatMap((row) => (row.music_track_id ? [row.music_track_id] : [])))]);
  if (trackError) {
    console.error("[admin:media-music] gagal membaca lagu", trackError.message);
    return byMedia;
  }
  const trackById = new Map((tracks ?? []).map((track) => [track.id, track]));
  const signed = await getSignedReadUrls(
    STORAGE_BUCKETS.musicInbox,
    (tracks ?? []).flatMap((track) => (track.pending_media_id ? [track.storage_path] : [])),
  );
  for (const row of rows) {
    const track = row.music_track_id ? trackById.get(row.music_track_id) : undefined;
    if (!track) continue;
    byMedia.set(row.id, {
      track: {
        id: track.id,
        title: track.title,
        artist: track.artist,
        audio_url: signed.get(track.storage_path) ?? track.audio_url,
        mime_type: track.mime_type,
        duration_seconds: track.duration_seconds,
        sort_order: track.sort_order,
      },
      startSeconds: row.music_start_seconds ?? 0,
      awaitingReview: Boolean(track.pending_media_id),
    });
  }
  return byMedia;
}

/**
 * Bentuk kartu moderasi untuk klien: IP mentah tidak ikut terserialisasi dan
 * seluruh item carousel (sampul + slide) memakai URL yang bisa dibuka — signed
 * URL inbox privat bila pin belum disetujui — agar moderator melihat semuanya.
 */
export type AdminMediaItem = Omit<MediaRow, "ip_address"> & {
  slides: MediaSlide[];
  has_ip: boolean;
  /** Anggota yang ditandai, agar moderator meninjau tag sebelum menyetujui. */
  tagged_members: AdminTaggedMember[];
  /** Lagu yang dipasang, agar moderator bisa mendengarnya sebelum menyetujui. */
  music: AdminPinMusic | null;
};

/** Slide per pin untuk satu halaman moderasi. Gagal baca = halaman gagal (fail-closed). */
type AdminSlideRow = MediaSlide & Pick<MediaSlideRow, "media_id" | "position">;

async function getAdminSlides(
  mediaIds: readonly string[],
): Promise<Map<string, AdminSlideRow[]>> {
  const bySlide = new Map<string, AdminSlideRow[]>();
  if (mediaIds.length === 0) return bySlide;
  const { data, error } = await createAdminSupabase()
    .from("media_slides")
    .select(PUBLIC_MEDIA_SLIDE_COLUMNS)
    .in("media_id", [...mediaIds]);
  if (error) {
    if (isSchemaOutdatedError(error)) return bySlide;
    throw new Error(`[admin:media-slides] ${error.code ?? ""} ${error.message}`.trim());
  }
  for (const row of data) {
    bySlide.set(row.media_id, [...(bySlide.get(row.media_id) ?? []), row]);
  }
  return bySlide;
}

/** Kolom detail yang dapat diubah di halaman "Edit postingan". */
const EDITABLE_MEDIA_COLUMNS =
  "id, title, caption, category, uploader_name, allow_comments, album_id, is_pinned, status, source, created_at, type, url, mime_type, width, height" as const;

/** Data halaman "Edit postingan": seluruh detail pin + seluruh item berurutan. */
export type AdminEditableMedia = Pick<
  MediaRow,
  | "id"
  | "title"
  | "caption"
  | "category"
  | "uploader_name"
  | "allow_comments"
  | "album_id"
  | "is_pinned"
  | "status"
  | "source"
  | "created_at"
> & {
  items: StoredMediaSource[];
  /** ID anggota yang sedang ditandai, untuk pemilih tag di editor. */
  member_ids: string[];
  /** Musik yang sedang dipasang, untuk pemilih musik di editor. */
  music: AdminPinMusic | null;
};

/** Media untuk moderasi profil admin, berhalaman (semua kolom, service role). */
export async function getAdminMedia(
  filter: MediaFilter = "all",
  page = 1,
): Promise<Paged<AdminMediaItem>> {
  const sb = createAdminSupabase();
  const { from, to } = pageBounds(page, ADMIN_MEDIA_PAGE_SIZE);
  let q = sb
    .from("media")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(from, to);
  if (filter !== "all") q = q.eq("status", filter);
  const { data, count } = await q;
  const rows = data ?? [];
  const ids = rows.map((row) => row.id);
  const [slidesByMedia, tagsByMedia, musicByMedia] = await Promise.all([
    getAdminSlides(ids),
    getAdminMemberTags(ids),
    getAdminPinMusic(ids),
  ]);
  const withSlides = rows.map((row) => ({
    row,
    slides: composeMediaSlides(row, slidesByMedia.get(row.id) ?? []),
  }));
  const readable = await readableMediaUrls(
    withSlides.flatMap(({ row, slides }) =>
      slides.map((slide) => ({ url: slide.url, status: row.status })),
    ),
  );
  return toPaged(
    withSlides.map(({ row: { ip_address, ...row }, slides }) => ({
      ...row,
      slides: slides.map((slide) => ({
        ...slide,
        url: readable.get(slide.url) ?? slide.url,
      })),
      has_ip: Boolean(ip_address),
      tagged_members: tagsByMedia.get(row.id) ?? [],
      music: musicByMedia.get(row.id) ?? null,
    })),
    count,
    page,
    ADMIN_MEDIA_PAGE_SIZE,
  );
}

/** Jumlah per status untuk label tab moderasi. */
export async function getMediaStatusCounts(): Promise<Record<MediaFilter, number>> {
  const sb = createAdminSupabase();
  const head = { count: "exact" as const, head: true };
  const byStatus = async (status?: MediaStatus) => {
    const query = sb.from("media").select("id", head);
    const { count } = await (status ? query.eq("status", status) : query);
    return count ?? 0;
  };
  const [pending, approved, rejected, all] = await Promise.all([
    byStatus("pending"),
    byStatus("approved"),
    byStatus("rejected"),
    byStatus(),
  ]);
  return { pending, approved, rejected, all };
}

/**
 * Ambil satu pin beserta detail dan SELURUH itemnya (sampul + slide) untuk
 * "Edit postingan". `url` tetap kanonis (identitas saat disimpan); `readUrl`
 * bisa dibuka editor (signed bila objek masih di inbox privat). Slide yang
 * gagal dibaca membuat halaman gagal: editor tidak boleh menyimpan susunan
 * yang tidak lengkap.
 */
export async function getAdminEditableMedia(
  id: string,
): Promise<AdminEditableMedia | null> {
  // Segmen URL bebas: tolak sebelum Postgres melempar 22P02 ke log.
  if (!isUuid(id)) return null;
  const { data, error } = await createAdminSupabase()
    .from("media")
    .select(EDITABLE_MEDIA_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (error) {
    console.error("[admin:media-edit] gagal membaca media", {
      code: error.code,
      message: error.message,
    });
    return null;
  }
  if (!data) return null;
  const [slideRows, tagsByMedia, musicByMedia] = await Promise.all([
    getAdminSlides([id]),
    getAdminMemberTags([id]),
    getAdminPinMusic([id]),
  ]);
  const slides = composeMediaSlides(data, slideRows.get(id) ?? []);
  const readable = await readableMediaUrls(
    slides.map((slide) => ({ url: slide.url, status: data.status })),
  );
  return {
    id: data.id,
    title: data.title,
    caption: data.caption,
    category: data.category,
    uploader_name: data.uploader_name,
    allow_comments: data.allow_comments,
    album_id: data.album_id,
    is_pinned: data.is_pinned,
    status: data.status,
    source: data.source,
    created_at: data.created_at,
    member_ids: (tagsByMedia.get(id) ?? []).map((member) => member.id),
    music: musicByMedia.get(id) ?? null,
    items: slides.map((slide) => ({
      url: slide.url,
      readUrl: readable.get(slide.url) ?? slide.url,
      type: slide.type,
      mimeType: slide.mime_type,
      width: slide.width,
      height: slide.height,
    })),
  };
}
