import { type Kysely, sql } from "kysely";
import { jsonArrayFrom, jsonObjectFrom } from "kysely/helpers/postgres";
import { writeDb } from "@/lib/db";
import type { MediaRow, MediaSlideRow, MediaStatus } from "@/lib/db/rows";
import type { DatabaseSchema } from "@/lib/db/schema.gen";
import type { MediaDetails } from "@/lib/media/metadata-schema";
import { type Change, orGone, Rejected, transaction } from "./job";
import { tagMembers } from "./mentions";
import { blockIp, senderIp } from "./senders";
import {
  attachSong,
  chooseSong,
  dropPendingSong,
  publishPendingSong,
  type SongChoice,
  type SongUpload,
} from "./songs";

export const PIN_FILE_USED = "Tiket unggahan ini sudah digunakan.";
export const PIN_GONE = "Postingan tidak ditemukan.";
const PIN_STALE = "Media sudah berubah di sesi lain. Muat ulang sebelum menyimpan lagi.";

/** Satu item carousel; item pertama sebuah Pin menjadi sampulnya. */
export type PinFile = Pick<MediaSlideRow, "height" | "mime_type" | "type" | "url" | "width">;
const FILE_COLUMNS = ["type", "url", "mime_type", "width", "height"] as const;

export interface PinState {
  status: MediaStatus;
  files: PinFile[];
  /** Lagu kiriman yang masih menunggu bersama Pin ini. */
  song: { path: string; contentHash: string | null } | null;
  /** Berganti setiap kali barisnya diubah, siapa pun yang mengubahnya. */
  version: string;
}

async function selectPin(db: Kysely<DatabaseSchema>, id: string): Promise<PinState | null> {
  const pin = await db
    .selectFrom("media")
    .select([...FILE_COLUMNS, "status", sql<string>`media.xmin::text`.as("version")])
    .select((eb) => [
      jsonArrayFrom(
        eb
          .selectFrom("media_slides")
          .select(FILE_COLUMNS)
          .whereRef("media_slides.media_id", "=", "media.id")
          .orderBy("position"),
      ).as("slides"),
      jsonObjectFrom(
        eb
          .selectFrom("music_tracks")
          .select(["storage_path as path", "content_hash as contentHash"])
          .whereRef("music_tracks.pending_media_id", "=", "media.id"),
      ).as("song"),
    ])
    .where("media.id", "=", id)
    .executeTakeFirst();
  if (!pin) return null;
  const { status, version, slides, song, ...cover } = pin;
  return { status, version, song, files: [cover, ...slides] };
}

/** Keadaan Pin saat ini, untuk memindahkan berkasnya; `null` = sudah dihapus. */
export const readPin = (id: string): Promise<PinState | null> => selectPin(writeDb(), id);

/** Status Pin yang isinya persis berkas-berkas ini, berurutan; `null` = belum ada. */
export async function pinStatusByFiles(urls: readonly string[]): Promise<MediaStatus | null> {
  const row = await writeDb()
    .selectFrom("media")
    .select("id")
    .where("url", "=", urls[0])
    .executeTakeFirst();
  const pin = row && (await readPin(row.id));
  const same =
    pin?.files.length === urls.length && pin.files.every((file, index) => file.url === urls[index]);
  return same ? pin.status : null;
}

/** Perubahan lain pada Pin yang sama menunggu sampai transaksi ini selesai. */
async function lockPin(change: Change, id: string, notFound?: string): Promise<PinState> {
  await change
    .selectFrom("media")
    .select("id")
    .where("id", "=", id)
    .forUpdate()
    .executeTakeFirstOrThrow(orGone(notFound));
  // Kueri terpisah: slide dan lagunya harus dibaca setelah kuncinya didapat.
  return (await selectPin(change, id))!;
}

const insertSlides = (change: Change, pinId: string, slides: readonly PinFile[]) =>
  change
    .insertInto("media_slides")
    .values(slides.map((slide, index) => ({ ...slide, media_id: pinId, position: index + 1 })))
    .execute();

export interface NewPin {
  files: readonly PinFile[];
  details: Pick<MediaRow, "allow_comments" | "caption" | "category" | "title" | "uploader_name">;
  memberIds: readonly string[];
  /** Pilihan dari pustaka, atau lagu baru yang diunggah bersamanya. */
  music: SongChoice | SongUpload | null;
  ip: string | null;
  /** Admin pengunggahnya; `null` = kiriman pengunjung. */
  adminId: string | null;
}

/**
 * Simpan Pin beserta slide, tag, dan lagunya, atau tidak sama sekali. Setiap
 * Pin mulai sebagai kiriman yang menunggu ditinjau.
 */
export function addPin(pin: NewPin): Promise<{ id: string; songKept: boolean }> {
  const [cover, ...slides] = pin.files;
  const { adminId, music } = pin;
  return transaction(
    async (change) => {
      const { id } = await change
        .insertInto("media")
        .values({
          ...cover,
          ...pin.details,
          ip_address: pin.ip,
          status: "pending",
          source: adminId ? "admin" : "public",
        })
        .returning("id")
        .executeTakeFirstOrThrow();
      if (slides.length > 0) await insertSlides(change, id, slides);
      let songKept = false;
      if (music && "path" in music) songKept = await attachSong(change, id, music, adminId);
      else if (music) await chooseSong(change, id, music);
      await tagMembers(change, id, pin.memberIds);
      return { id, songKept };
    },
    { duplicate: PIN_FILE_USED },
  );
}

export interface PinEdit {
  /** Keadaan yang dilihat editor; bila sudah berbeda, tidak ada yang disimpan. */
  seen: { files: readonly string[]; status: MediaStatus };
  /** Susunan baru: alamat berkas yang dipertahankan atau berkas baru; `null` = tidak diubah. */
  files: readonly (PinFile | string)[] | null;
  details: MediaDetails;
  /** `null` = tag anggota tidak diubah. */
  memberIds: readonly string[] | null;
  /** `null` = musik tidak diubah. */
  music: SongChoice | null;
}

/** Berkas menurut susunan barunya; yang dipertahankan harus memang milik Pin ini. */
function arrangeFiles(
  current: readonly PinFile[],
  plan: readonly (PinFile | string)[],
): PinFile[] {
  const files = plan.flatMap((item) =>
    typeof item === "string" ? (current.find((file) => file.url === item) ?? []) : item,
  );
  if (files.length !== plan.length || new Set(files.map((file) => file.url)).size !== plan.length) {
    throw new Rejected("Susunan media tidak valid. Muat ulang lalu coba lagi.", 400);
  }
  return files;
}

/** Simpan "Edit postingan"; yang dikembalikan berkas yang tidak dipakai lagi. */
export function editPin(
  id: string,
  { seen, files: plan, details, memberIds, music }: PinEdit,
): Promise<{ urls: string[]; song: string | null }> {
  const { created_at: createdAt, is_pinned: isPinned, ...texts } = details;
  return transaction(
    async (change) => {
      const pin = await lockPin(change, id, PIN_GONE);
      const current = pin.files.map((file) => file.url);
      if (pin.status !== seen.status || current.join("\n") !== seen.files.join("\n")) {
        throw new Rejected(PIN_STALE);
      }
      const files = plan ? arrangeFiles(pin.files, plan) : pin.files;
      if (plan) await change.deleteFrom("media_slides").where("media_id", "=", id).execute();
      await change
        .updateTable("media")
        .set({
          ...files[0],
          ...texts,
          is_pinned: isPinned && pin.status === "approved",
          ...(createdAt && { created_at: createdAt }),
        })
        .where("id", "=", id)
        .execute();
      if (plan && files.length > 1) await insertSlides(change, id, files.slice(1));
      const song = music ? await chooseSong(change, id, music) : null;
      if (memberIds) await tagMembers(change, id, memberIds);
      const kept = new Set(files.map((file) => file.url));
      return { urls: current.filter((url) => !kept.has(url)), song };
    },
    { duplicate: PIN_FILE_USED, missing: "Album tidak ditemukan. Muat ulang lalu pilih lagi." },
  );
}

export interface PinReview {
  status: "approved" | "rejected";
  adminId: string;
  /** Pin yang berkasnya sudah dibuka; bila sudah berubah, tidak jadi disetujui. */
  version?: string;
  /** Sekaligus blokir IP pengunggahnya. */
  blockUploader?: boolean;
}

/**
 * Setujui atau tolak sebuah Pin. Lagu kirimannya ikut masuk pustaka saat
 * disetujui; menolak Pin yang pernah tayang tidak menarik lagunya kembali.
 * Yang dikembalikan berkas lagu kiriman yang ternyata sudah ada di pustaka.
 */
export function reviewPin(
  id: string,
  { status, adminId, version, blockUploader }: PinReview,
): Promise<string | null> {
  return transaction(async (change) => {
    const pin = await lockPin(change, id);
    if (blockUploader) {
      const ip = await senderIp(change, "media", id, "IP pengunggah tidak tersedia.");
      await blockIp(change, ip, { reason: "Diblokir dari moderasi media", adminId });
    }
    // Klik ganda, atau admin lain lebih dulu memutuskan hal yang sama.
    if (pin.status === status) return null;
    if (version && pin.version !== version) throw new Rejected(PIN_STALE);
    const droppedSong =
      status === "approved" && pin.song
        ? await publishPendingSong(change, id, pin.song.contentHash)
        : null;
    await change
      .updateTable("media")
      .set({
        status,
        reviewed_by: adminId,
        reviewed_at: sql<string>`now()`,
        ...(status === "rejected" && { is_pinned: false }),
      })
      .where("id", "=", id)
      .execute();
    return droppedSong;
  });
}

/** Hapus Pin beserta isinya; yang dikembalikan berkas-berkasnya. */
export function deletePin(id: string): Promise<{ urls: string[]; song: string | null }> {
  return transaction(async (change) => {
    const pin = await lockPin(change, id);
    const song = await dropPendingSong(change, id);
    await change.deleteFrom("media").where("id", "=", id).execute();
    return { urls: pin.files.map((file) => file.url), song };
  });
}

export async function setPinHighlight(id: string, highlighted: boolean): Promise<void> {
  await writeDb()
    .updateTable("media")
    .set({ is_pinned: highlighted })
    .where("id", "=", id)
    .where("status", "=", "approved")
    .returning("id")
    .executeTakeFirstOrThrow(orGone("Media harus disetujui sebelum dijadikan sorotan."));
}

/** Masukkan atau keluarkan Pin dari album; yang dikembalikan slug album yang isinya berubah. */
export function setPinAlbum(id: string, albumId: string | null): Promise<string[]> {
  return transaction(async (change) => {
    const pin = await change
      .selectFrom("media")
      .leftJoin("albums", "albums.id", "media.album_id")
      .select(["media.album_id", "albums.slug"])
      .where("media.id", "=", id)
      .forUpdate("media")
      .executeTakeFirstOrThrow(orGone());
    if (pin.album_id === albumId) return [];
    const album = albumId
      ? await change
          .selectFrom("albums")
          .select("slug")
          .where("id", "=", albumId)
          .forKeyShare()
          .executeTakeFirstOrThrow(orGone("Album tidak ditemukan."))
      : null;
    await change.updateTable("media").set({ album_id: albumId }).where("id", "=", id).execute();
    return [album?.slug, pin.slug].flatMap((slug) => slug ?? []);
  });
}

/** Alamat berkas yang masih dipakai sampul atau slide mana pun. */
export async function pinFilesInUse(urls: readonly string[]): Promise<Set<string>> {
  if (urls.length === 0) return new Set();
  const used = await writeDb()
    .selectFrom("media")
    .select("url")
    .where("url", "in", urls)
    .unionAll((eb) => eb.selectFrom("media_slides").select("url").where("url", "in", urls))
    .execute();
  return new Set(used.map((file) => file.url));
}
