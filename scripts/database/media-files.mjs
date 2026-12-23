import { mkdir, rename, stat, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { actualStatus, isBusyStatus } from "../../src/lib/storage/status.mts";

/** Alamat publik Supabase Storage di dalam teks apa pun, termasuk HTML dan JSON. */
const PUBLIC_FILE =
  /https:\/\/[^\s"'<>\\]+?\/storage\/v1\/object\/public\/([a-z-]+\/[^\s"'<>\\?#]+)/g;
const PARALLEL = 3;
const ATTEMPTS = 6;
/** Unduhan dianggap putus bila tidak ada data masuk selama ini. */
const STALL_MS = 30_000;

/** Kotak masuk privat dari bucket publiknya, sama dengan STORAGE_BUCKETS di src/lib/constants.ts. */
const INBOXES = { media: "media-inbox", music: "music-inbox" };

/**
 * @typedef {{ url: string; path: string }} MediaFile
 * @typedef {{ service: string; headers: Record<string, string> }} StorageAccess
 * @typedef {{ downloaded: number; kept: number; bytes: number; unavailable: string[]; failed: string[] }} DownloadReport
 */

/**
 * Semua foto, video, dan lagu yang alamatnya disebut di `texts`.
 *
 * @param {Iterable<string>} texts
 * @returns {MediaFile[]}
 */
export function mediaFilesIn(texts) {
  const files = new Map();
  for (const text of texts) {
    for (const [url, encodedPath] of text.matchAll(PUBLIC_FILE)) {
      const path = safePath(encodedPath);
      if (path && !files.has(path)) files.set(path, { url, path });
    }
  }
  return [...files.values()];
}

/** Jalur di dalam folder cadangan, atau `null` bila bisa keluar dari sana. */
function safePath(encoded) {
  let path;
  try {
    path = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  const safe = path
    .split("/")
    .every((part) => part !== "" && !/^\.+$/.test(part) && !/[\\:*?"<>|\p{Cc}]/u.test(part));
  return safe ? path : null;
}

/**
 * Tempat sebuah berkas bisa berada: bucket publiknya, atau kotak masuk privat
 * selama belum disetujui. Kuncinya hanya dikirim ke layanan milik situs ini.
 *
 * @param {MediaFile} file
 * @param {StorageAccess} [access]
 */
function sourcesOf(file, access) {
  const [bucket, ...rest] = file.path.split("/");
  const inbox = INBOXES[bucket];
  const root = `${access?.service}/object/public/${bucket}/`;
  if (!access || !inbox || !file.url.startsWith(root)) return [file];
  return [
    file,
    {
      url: `${access.service}/object/authenticated/${inbox}/${file.url.slice(root.length)}`,
      path: [inbox, ...rest].join("/"),
      headers: access.headers,
    },
  ];
}

/**
 * Unduh berkas yang belum ada di `folder`. Nama berkas di Storage tidak pernah
 * dipakai ulang, jadi unduhan bisa dilanjutkan kapan saja dan cadangan
 * berikutnya hanya mengambil yang baru. Dengan `access`, kiriman yang belum
 * disetujui ikut diambil.
 *
 * @param {MediaFile[]} files
 * @param {string} folder
 * @param {{ access?: StorageAccess; fetchFile?: typeof fetch; log?: (message: string) => void; retryDelayMs?: number }} [options]
 * @returns {Promise<DownloadReport>}
 */
export async function downloadMediaFiles(
  files,
  folder,
  { access, fetchFile = fetch, log = () => {}, retryDelayMs = 2_000 } = {},
) {
  /** @type {DownloadReport} */
  const report = { downloaded: 0, kept: 0, bytes: 0, unavailable: [], failed: [] };
  const queue = [...files];

  /** @returns {Promise<"kept" | "downloaded" | "unavailable" | "failed">} */
  async function collect(file) {
    for (const source of sourcesOf(file, access)) {
      const target = `${folder}/${source.path}`;
      if (await isSaved(target)) return "kept";
      const result = await download(source, fetchFile, retryDelayMs);
      if (result === "unavailable") continue;
      if (result === "failed") return result;
      await save(target, result);
      report.bytes += result.byteLength;
      return "downloaded";
    }
    return "unavailable";
  }

  async function worker() {
    for (let file = queue.shift(); file; file = queue.shift()) {
      const outcome = await collect(file);
      if (outcome === "unavailable" || outcome === "failed") {
        report[outcome].push(file.path);
        continue;
      }
      report[outcome] += 1;
      if (outcome === "downloaded") {
        log(`${report.downloaded + report.kept}/${files.length} ${file.path}`);
      }
    }
  }
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  return report;
}

async function isSaved(path) {
  try {
    return (await stat(path)).size > 0;
  } catch {
    return false;
  }
}

/** Nama sementara dulu: berkas yang terputus tidak pernah dianggap selesai. */
async function save(target, bytes) {
  await mkdir(dirname(target), { recursive: true });
  await writeFile(`${target}.part`, bytes);
  await rename(`${target}.part`, target);
}

class KeyRefusedError extends Error {
  constructor() {
    super(
      "Supabase menolak kunci unggahannya. Pasang yang baru di Pengaturan → Unggahan, atau di SUPABASE_SECRET_KEY bila diatur lewat environment.",
    );
  }
}

/** @returns {Promise<Buffer | "unavailable" | "failed">} isi berkas, atau alasan gagalnya */
async function download({ url, headers }, fetchFile, retryDelayMs) {
  let chunks = [];
  let size = 0;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    const connection = new AbortController();
    const stalled = setTimeout(() => connection.abort(), STALL_MS);
    try {
      const response = await fetchFile(url, {
        signal: connection.signal,
        headers: { ...headers, ...(size > 0 && { range: `bytes=${size}-` }) },
      });
      if (!response.ok) {
        const status = actualStatus(response.status, await response.text());
        if (isBusyStatus(status)) throw new Error(`status ${status}`);
        if (headers && (status === 401 || status === 403)) throw new KeyRefusedError();
        return "unavailable";
      }
      if (response.status !== 206) {
        chunks = [];
        size = 0;
      }
      for await (const chunk of response.body ?? []) {
        chunks.push(chunk);
        size += chunk.byteLength;
        stalled.refresh();
      }
      return Buffer.concat(chunks);
    } catch (error) {
      if (error instanceof KeyRefusedError) throw error;
      if (attempt < ATTEMPTS) {
        await new Promise((resolve) => setTimeout(resolve, retryDelayMs * attempt));
      }
    } finally {
      clearTimeout(stalled);
    }
  }
  return "failed";
}
