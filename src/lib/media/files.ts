import "server-only";
import { STORAGE_BUCKETS } from "@/lib/constants";
import type { MediaRow } from "@/lib/db/rows";
import { moveFile, removeFiles, temporaryUrls } from "@/lib/storage";
import { publicFilePath, publicFileUrl } from "@/lib/storage/address.mts";
import { attempt } from "@/lib/store/job";
import { pinFilesInUse } from "@/lib/store/pins";
import { songFilesInUse } from "@/lib/store/songs";

/**
 * Berkas sebuah Pin dan lagu kirimannya. Berkas berada di bucket publik HANYA
 * selama Pin-nya disetujui; selain itu di kotak masuk privat, dengan path yang
 * sama. Kolom `url` selalu berisi alamat publiknya.
 */
export interface PinFiles {
  urls: readonly string[];
  /** Path lagu kiriman, bila ada. */
  song: string | null;
}

/** Bucket publik dan kotak masuk privat untuk satu jenis berkas. */
interface Place {
  open: string;
  inbox: string;
}
const MEDIA: Place = { open: STORAGE_BUCKETS.media, inbox: STORAGE_BUCKETS.mediaInbox };
const MUSIC: Place = { open: STORAGE_BUCKETS.music, inbox: STORAGE_BUCKETS.musicInbox };

export const mediaFileUrl = (path: string) => publicFileUrl(MEDIA.open, path);
export const songFileUrl = (path: string) => publicFileUrl(MUSIC.open, path);
const mediaFilePath = (url: string) => publicFilePath(MEDIA.open, url);

/** Buka semua berkas untuk umum, atau kembalikan ke kotak masuk; `false` = ada yang gagal. */
export async function placePinFiles(files: PinFiles, visible: boolean): Promise<boolean> {
  const move = ({ open, inbox }: Place, path: string) =>
    visible ? moveFile(inbox, open, path) : moveFile(open, inbox, path);
  const moved = await Promise.all([
    ...files.urls.map((url) => {
      const path = mediaFilePath(url);
      return path !== null && move(MEDIA, path);
    }),
    files.song === null || move(MUSIC, files.song),
  ]);
  return moved.every(Boolean);
}

/** Berkas yang tidak dirujuk database; hanya itu yang boleh ditarik atau dihapus. */
async function unusedFiles({ urls, song }: PinFiles): Promise<PinFiles> {
  const [usedUrls, usedSongs] = await Promise.all([
    pinFilesInUse(urls),
    songFilesInUse(song ? [song] : []),
  ]);
  return {
    urls: urls.filter((url) => !usedUrls.has(url)),
    song: song && !usedSongs.has(song) ? song : null,
  };
}

const removeFrom = ({ open, inbox }: Place, paths: readonly string[]) =>
  Promise.all([removeFiles(open, paths), removeFiles(inbox, paths)]);

/** Hapus berkas yang tidak dirujuk database; bila tidak bisa dipastikan, dibiarkan. */
export async function removeUnusedFiles(files: PinFiles): Promise<void> {
  await attempt("media:cleanup", "", async () => {
    const { urls, song } = await unusedFiles(files);
    const paths = urls.flatMap((url) => mediaFilePath(url) ?? []);
    await Promise.all([removeFrom(MEDIA, paths), removeFrom(MUSIC, song ? [song] : [])]);
  });
}

/** Tarik berkas yang batal dipakai ke kotak masuk, supaya kirimannya bisa diulang. */
export async function returnUnusedFiles(files: PinFiles): Promise<void> {
  await attempt("media:return", "", async () => placePinFiles(await unusedFiles(files), false));
}

/** URL yang bisa dibuka admin: publik bila disetujui, signed URL kotak masuk bila belum. */
export async function readableMediaUrls(
  rows: ReadonlyArray<Pick<MediaRow, "url" | "status">>,
): Promise<Map<string, string>> {
  const hiddenPath = (row: Pick<MediaRow, "url" | "status">) =>
    row.status === "approved" ? null : mediaFilePath(row.url);
  const signed = await temporaryUrls(
    MEDIA.inbox,
    rows.flatMap((row) => hiddenPath(row) ?? []),
  );
  return new Map(
    rows.map((row) => {
      const path = hiddenPath(row);
      // Kiriman pending dari versi lama mungkin masih berada di bucket publik.
      return [row.url, (path && signed.get(path)) || row.url];
    }),
  );
}
