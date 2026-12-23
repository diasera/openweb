import "server-only";
import {
  type FileObject,
  StorageApiError,
  StorageClient,
  type StorageError,
  StorageUnknownError,
} from "@supabase/storage-js";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { storageKey } from "@/lib/secrets";
import { PUBLIC_UPLOAD_CACHE_CONTROL } from "@/lib/uploads/policy";
import { delay } from "@/lib/utils/concurrency";
import { storageHeaders } from "./access.mts";
import { storageServiceUrl } from "./address.mts";
import { isBusyStatus } from "./status.mts";

/**
 * Satu-satunya pintu server ke Supabase Storage. Memegang kunci rahasia, jadi
 * siapa yang boleh memindahkan atau menghapus diputuskan pemanggilnya.
 */

/** Cukup untuk menyalin berkas 50 MB antar-bucket. */
const REQUEST_TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MS = [300, 1_000];
const TEMPORARY_URL_SECONDS = 60 * 60;

type Answer<T> = { data: T; error: null } | { data: null; error: StorageError };

const request: typeof fetch = (input, init) =>
  fetch(input, { ...init, cache: "no-store", signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });

/** Pemilik situs belum memasang kunci unggahannya di panel. */
export const UPLOADS_NOT_READY =
  "Unggahan belum diaktifkan. Pemilik situs perlu memasang kuncinya di Pengaturan, tab Unggahan.";

async function client(): Promise<StorageClient> {
  const key = await storageKey();
  if (!key) throw new Error(UPLOADS_NOT_READY);
  return new StorageClient(storageServiceUrl(), storageHeaders(key), request);
}

const filesIn = async (bucket: string) => (await client()).from(bucket);

/**
 * Layak diulang: sambungan putus atau layanannya sedang sibuk. Yang sudah
 * menunggu sampai batas waktu tidak diulang, supaya orangnya tidak ikut
 * menunggu berkali-kali.
 */
function isTemporary(error: StorageError): boolean {
  if (error instanceof StorageUnknownError) {
    return !(error.originalError instanceof Error && error.originalError.name === "TimeoutError");
  }
  return isBusyStatus(Number(error.statusCode) || (error.status ?? 0));
}

/** Ulangi permintaan yang gagal sesaat. Semua permintaan di modul ini aman diulang. */
async function ask<T>(work: () => Promise<Answer<T>>): Promise<Answer<T>> {
  for (const wait of RETRY_DELAYS_MS) {
    const answer = await work();
    if (!answer.error || !isTemporary(answer.error)) return answer;
    await delay(wait);
  }
  return work();
}

const isMissing = (error: StorageError) =>
  error instanceof StorageApiError &&
  (error.code === "NoSuchKey" || (error.code === undefined && error.status === 404));

function report(action: string, bucket: string, error: StorageError): void {
  console.warn(`[storage:${action}] permintaan gagal`, {
    bucket,
    code: (error instanceof StorageApiError && error.code) || error.name,
    message: error.message,
  });
}

interface StoredFile {
  size: number;
  mimeType: string;
}

/** Ukuran dan jenis sebuah berkas; `null` = tidak ada. Galat = belum bisa dipastikan. */
export async function fileInfo(bucket: string, path: string): Promise<StoredFile | null> {
  const { data, error } = await ask(async () => (await filesIn(bucket)).info(path));
  if (!error) return { size: data.size ?? 0, mimeType: data.contentType ?? "" };
  if (isMissing(error)) return null;
  throw error;
}

/** Paling banyak `length` byte pertama, sekalipun server mengirim seluruh berkasnya. */
export async function readFileStart(
  bucket: string,
  path: string,
  length: number,
): Promise<Uint8Array | null> {
  const { data, error } = await ask<ReadableStream<Uint8Array>>(async () =>
    (await filesIn(bucket))
      .setHeader("range", `bytes=0-${length - 1}`)
      .download(path)
      .asStream(),
  );
  if (error) {
    if (isMissing(error)) return null;
    throw error;
  }
  const start = new Uint8Array(length);
  let filled = 0;
  // Keluar dari perulangan ikut menghentikan sisa unduhannya.
  for await (const chunk of data) {
    const part = chunk.subarray(0, length - filled);
    start.set(part, filled);
    filled += part.length;
    if (filled === length) break;
  }
  return start.subarray(0, filled);
}

/**
 * Server bisa sudah menyelesaikan permintaan yang jawabannya gagal, atau
 * permintaan lain mendahului; jadi hasilnya dilihat langsung.
 */
async function hasArrived(bucket: string, path: string): Promise<boolean> {
  return (await fileInfo(bucket, path).catch(() => null)) !== null;
}

/** Izin unggah langsung untuk satu path baru; `null` = penyimpanan belum siap. */
export async function createUploadUrl(
  bucket: string,
  path: string,
): Promise<{ signedUrl: string; token: string } | null> {
  const { data, error } = await ask(async () => (await filesIn(bucket)).createSignedUploadUrl(path));
  if (error) report("sign", bucket, error);
  return data;
}

/** Simpan berkas kecil yang terlanjur sampai di server; `path` harus baru dan acak. */
export async function storeFile(
  bucket: string,
  path: string,
  file: Blob,
  mimeType: string,
): Promise<boolean> {
  const { error } = await ask(async () =>
    (await filesIn(bucket)).upload(path, file.slice(0, file.size, mimeType), {
      cacheControl: PUBLIC_UPLOAD_CACHE_CONTROL,
    }),
  );
  if (!error || (await hasArrived(bucket, path))) return true;
  report("store", bucket, error);
  return false;
}

/** Pindahkan berkas antar-bucket dengan path yang sama; `true` juga bila sudah berada di tujuan. */
export async function moveFile(from: string, to: string, path: string): Promise<boolean> {
  const { error } = await ask(async () => (await filesIn(from)).move(path, path, { destinationBucket: to }));
  if (!error || (await hasArrived(to, path))) return true;
  report("move", from, error);
  return false;
}

/** Hapus berkas dengan path tepercaya; yang sudah tidak ada dianggap terhapus. */
export async function removeFiles(bucket: string, paths: readonly string[]): Promise<boolean> {
  if (paths.length === 0) return true;
  const { error } = await ask(async () => (await filesIn(bucket)).remove([...paths]));
  if (error) report("remove", bucket, error);
  return !error;
}

/** Satu halaman isi folder, dari yang paling lama. */
export async function listFiles(
  bucket: string,
  folder: string,
  page: { limit: number; offset: number },
): Promise<FileObject[]> {
  const { data, error } = await ask(async () =>
    (await filesIn(bucket)).list(folder, {
      ...page,
      sortBy: { column: "created_at", order: "asc" },
    }),
  );
  if (error) throw error;
  return data;
}

/** Alamat baca sementara untuk berkas privat; path yang tidak bisa dibuka tidak ada di hasil. */
export async function temporaryUrls(
  bucket: string,
  paths: readonly string[],
): Promise<Map<string, string>> {
  if (paths.length === 0) return new Map();
  const { data, error } = await ask(async () =>
    (await filesIn(bucket)).createSignedUrls([...paths], TEMPORARY_URL_SECONDS),
  );
  if (error) report("read", bucket, error);
  return new Map(
    (data ?? []).flatMap(({ path, signedUrl }) => (path && signedUrl ? [[path, signedUrl]] : [])),
  );
}

/** Apakah sebuah kunci baru benar-benar membuka penyimpanan proyek ini. */
export async function opensStorage(key: string): Promise<boolean> {
  const candidate = new StorageClient(storageServiceUrl(), storageHeaders(key), request);
  const { data, error } = await ask(() => candidate.listBuckets());
  if (error && isTemporary(error)) throw error;
  return data !== null && data.some(({ id }) => id === STORAGE_BUCKETS.media);
}
