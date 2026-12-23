import { type Insertable, sql } from "kysely";
import { writeDb } from "@/lib/db";
import type { MusicTrackRow } from "@/lib/db/rows";
import type { MusicTracksTable } from "@/lib/db/schema.gen";
import { clampMusicStart } from "@/lib/music/pin-music";
import { type Change, gone, orGone, Rejected, transaction } from "./job";

/** Lagu yang berkasnya sudah diunggah dan diperiksa. */
export interface NewSong {
  title: string;
  artist: string | null;
  /** Lokasi berkas di Storage, dan alamat publiknya setelah masuk pustaka. */
  path: string;
  url: string;
  mimeType: string;
  durationSeconds: number | null;
  contentHash: string | null;
}

/**
 * Isi pustaka diubah bergantian, jadi berkas yang sama tidak masuk dua kali dan
 * dua lagu tidak pernah berebut satu nomor urut.
 */
const holdLibrary = (change: Change) =>
  sql`select pg_advisory_xact_lock(hashtextextended('music:library', 0))`.execute(change);
const LAST_PLACE = sql<number>`(
  select coalesce(max(sort_order), -1) + 1 from music_tracks where pending_media_id is null
)`;

/** Lagu pustaka yang berkasnya sama persis, supaya satu berkas cukup disimpan sekali. */
async function findTwin(
  change: Change,
  contentHash: string | null,
): Promise<Pick<MusicTrackRow, "id" | "title" | "duration_seconds"> | null> {
  if (!contentHash) return null;
  const twin = await change
    .selectFrom("music_tracks")
    .select(["id", "title", "duration_seconds"])
    .where("content_hash", "=", contentHash)
    .where("is_active", "=", true)
    .orderBy("created_at")
    .limit(1)
    .forKeyShare()
    .executeTakeFirst();
  return twin ?? null;
}

const songColumns = (song: NewSong, adminId: string | null): Insertable<MusicTracksTable> => ({
  title: song.title,
  artist: song.artist,
  audio_url: song.url,
  mime_type: song.mimeType,
  storage_path: song.path,
  duration_seconds: song.durationSeconds,
  content_hash: song.contentHash,
  created_by: adminId,
});

/** Tambah lagu ke pustaka dari menu Musik, di urutan terakhir playlist. */
export function addSong(song: NewSong, adminId: string): Promise<void> {
  return transaction(
    async (change) => {
      await holdLibrary(change);
      const twin = await findTwin(change, song.contentHash);
      if (twin) {
        throw new Rejected(`Berkas ini sudah ada di pustaka sebagai “${twin.title}”.`);
      }
      await change
        .insertInto("music_tracks")
        .values({ ...songColumns(song, adminId), sort_order: LAST_PLACE })
        .execute();
    },
    { duplicate: "Tiket unggahan audio ini sudah digunakan." },
  );
}

const SONG_GONE = "Lagu tidak ditemukan. Muat ulang halaman.";

/** Ubah lagu pustaka; kiriman yang belum disetujui ditinjau bersama Pin-nya. */
const updateSong = (id: string) =>
  writeDb()
    .updateTable("music_tracks")
    .where("id", "=", id)
    .where("pending_media_id", "is", null)
    .returning("id");

export async function renameSong(id: string, title: string, artist: string | null): Promise<void> {
  await updateSong(id).set({ title, artist }).executeTakeFirstOrThrow(orGone(SONG_GONE));
}

/** Balik satu sakelar lagu tanpa membaca nilainya lebih dulu. */
export async function toggleSong(id: string, field: "in_playlist" | "is_active"): Promise<void> {
  await updateSong(id)
    .set({ [field]: sql`not ${sql.ref(field)}` })
    .executeTakeFirstOrThrow(orGone(SONG_GONE));
}

/** Tukar tempat dengan lagu di atas (-1) atau di bawahnya (1), lalu rapikan nomornya. */
export function moveSong(id: string, delta: -1 | 1): Promise<void> {
  return transaction(async (change) => {
    await holdLibrary(change);
    const songs = await change
      .selectFrom("music_tracks")
      .select("id")
      .where("pending_media_id", "is", null)
      .orderBy("sort_order")
      .orderBy("created_at")
      .orderBy("id")
      .execute();
    const ids = songs.map((song) => song.id);
    const from = ids.indexOf(id);
    if (from < 0) throw gone(SONG_GONE);
    const to = from + delta;
    if (to < 0 || to >= ids.length) return;
    [ids[from], ids[to]] = [ids[to], ids[from]];
    await sql`
      update music_tracks set sort_order = placed.place - 1
      from unnest(${ids}::uuid[]) with ordinality as placed (id, place)
      where music_tracks.id = placed.id and music_tracks.sort_order <> placed.place - 1
    `.execute(change);
  });
}

/** Hapus lagu dari pustaka; Pin yang memakainya hanya kehilangan musiknya. */
export function deleteSong(id: string): Promise<string> {
  return transaction(async (change) => {
    // Menghapus lagu ikut mengubah Pin pemakainya, jadi Pin-nya dikunci lebih dulu.
    await change
      .selectFrom("media")
      .select("id")
      .where("music_track_id", "=", id)
      .orderBy("id")
      .forUpdate()
      .execute();
    const { storage_path: path } = await change
      .deleteFrom("music_tracks")
      .where("id", "=", id)
      .where("pending_media_id", "is", null)
      .returning("storage_path")
      .executeTakeFirstOrThrow(orGone(SONG_GONE));
    return path;
  });
}

/** Berkas lagu yang masih dipakai, dari daftar lokasi yang ditanyakan. */
export async function songFilesInUse(paths: readonly string[]): Promise<Set<string>> {
  if (paths.length === 0) return new Set();
  const used = await writeDb()
    .selectFrom("music_tracks")
    .select("storage_path")
    .where("storage_path", "in", paths)
    .execute();
  return new Set(used.map((song) => song.storage_path));
}

// ---- Musik sebuah Pin -------------------------------------------------------------

/** Lagu dari pustaka; `trackId: null` = lepas musiknya. */
export interface SongChoice {
  trackId: string | null;
  startSeconds: number;
}

/** Lagu baru yang diunggah bersama sebuah Pin. */
export interface SongUpload extends NewSong {
  startSeconds: number;
}

async function playOnPin(
  change: Change,
  pinId: string,
  song: Pick<MusicTrackRow, "id" | "duration_seconds"> | null,
  startSeconds: number,
): Promise<void> {
  await change
    .updateTable("media")
    .set({
      music_track_id: song?.id ?? null,
      music_start_seconds: song ? clampMusicStart(startSeconds, song.duration_seconds) : 0,
    })
    .where("id", "=", pinId)
    .execute();
}

/** Buang lagu kiriman sebuah Pin; yang dikembalikan berkasnya, untuk dihapus. */
export async function dropPendingSong(change: Change, pinId: string): Promise<string | null> {
  const dropped = await change
    .deleteFrom("music_tracks")
    .where("pending_media_id", "=", pinId)
    .returning("storage_path")
    .executeTakeFirst();
  return dropped?.storage_path ?? null;
}

/**
 * Pasang atau lepas musik sebuah Pin; yang dikembalikan berkas kiriman yang
 * digantikan. Lagunya harus terbuka di pustaka, atau kiriman milik Pin itu
 * sendiri. Lagu yang sudah disembunyikan tidak mengubah musik yang ada, dan
 * tidak menggagalkan penyimpanan Pin-nya.
 */
export async function chooseSong(
  change: Change,
  pinId: string,
  { trackId, startSeconds }: SongChoice,
): Promise<string | null> {
  const song = trackId
    ? await change
        .selectFrom("music_tracks")
        .select(["id", "duration_seconds", "pending_media_id"])
        .where("id", "=", trackId)
        .where((eb) => eb.or([eb("is_active", "=", true), eb("pending_media_id", "=", pinId)]))
        .forKeyShare()
        .executeTakeFirst()
    : null;
  if (song === undefined) return null;
  await playOnPin(change, pinId, song, startSeconds);
  return song?.pending_media_id === pinId ? null : dropPendingSong(change, pinId);
}

/**
 * Pasang lagu yang diunggah bersama Pin baru. Lagunya menunggu privat sampai
 * Pin itu disetujui. `false` = berkas yang sama sudah ada di pustaka, jadi
 * lagu pustaka itu yang dipakai dan kirimannya tidak disimpan.
 */
export async function attachSong(
  change: Change,
  pinId: string,
  song: SongUpload,
  adminId: string | null,
): Promise<boolean> {
  const twin = await findTwin(change, song.contentHash);
  if (twin) {
    await playOnPin(change, pinId, twin, song.startSeconds);
    return false;
  }
  const added = await change
    .insertInto("music_tracks")
    .values({
      ...songColumns(song, adminId),
      pending_media_id: pinId,
      is_active: false,
      in_playlist: false,
    })
    .returning(["id", "duration_seconds"])
    .executeTakeFirstOrThrow();
  await playOnPin(change, pinId, added, song.startSeconds);
  return true;
}

/**
 * Masukkan lagu kiriman ke pustaka saat Pin-nya disetujui, sebagai lagu yang
 * hanya dipakai Pin. Bila berkas yang sama sudah lebih dulu masuk, Pin memakai
 * lagu itu dan berkas kirimannya dikembalikan untuk dihapus.
 */
export async function publishPendingSong(
  change: Change,
  pinId: string,
  contentHash: string | null,
): Promise<string | null> {
  await holdLibrary(change);
  const twin = await findTwin(change, contentHash);
  if (twin) {
    await change
      .updateTable("media")
      .set({ music_track_id: twin.id })
      .where("id", "=", pinId)
      .execute();
    return dropPendingSong(change, pinId);
  }
  await change
    .updateTable("music_tracks")
    .set({ pending_media_id: null, is_active: true, in_playlist: false, sort_order: LAST_PLACE })
    .where("pending_media_id", "=", pinId)
    .execute();
  return null;
}
