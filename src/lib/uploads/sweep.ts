import "server-only";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { mediaFileUrl } from "@/lib/media/files";
import { listFiles, removeFiles } from "@/lib/storage";
import { articleFilesInUse } from "@/lib/store/content";
import { attempt } from "@/lib/store/job";
import { pinFilesInUse } from "@/lib/store/pins";
import { songFilesInUse } from "@/lib/store/songs";
import { UPLOAD_TICKET_TTL_SECONDS } from "./ticket";

const SWEEP_BATCH = 100;
/** Batas halaman per target per sapuan; sisa diteruskan sapuan berikutnya. */
const SWEEP_MAX_PAGES = 20;
/** Setelah tiket kedaluwarsa, objek tanpa baris DB tidak mungkin difinalisasi lagi. */
const DIRECT_UPLOAD_GRACE_MS = (UPLOAD_TICKET_TTL_SECONDS + 60 * 60) * 1000;
/** Draf artikel bisa terbuka berjam-jam sebelum disimpan. */
const ARTICLE_IMAGE_GRACE_MS = 48 * 60 * 60 * 1000;

type SweepTarget = {
  bucket: string;
  folder: string;
  graceMs: number;
  /** Hanya objek dengan nama yang cocok yang boleh disapu. */
  names?: RegExp;
  /** Path yang masih dirujuk database. */
  inUse: (paths: string[]) => Promise<Set<string>>;
};

/** Berkas Pin dirujuk lewat alamat publiknya, bukan path-nya. */
async function pinPathsInUse(paths: string[]): Promise<Set<string>> {
  const byUrl = new Map(paths.map((path) => [mediaFileUrl(path), path]));
  const used = await pinFilesInUse([...byUrl.keys()]);
  return new Set([...used].flatMap((url) => byUrl.get(url) ?? []));
}

const SWEEP_TARGETS: readonly SweepTarget[] = [
  {
    bucket: STORAGE_BUCKETS.mediaInbox,
    folder: "public",
    graceMs: DIRECT_UPLOAD_GRACE_MS,
    inUse: pinPathsInUse,
  },
  {
    bucket: STORAGE_BUCKETS.mediaInbox,
    folder: "admin",
    graceMs: DIRECT_UPLOAD_GRACE_MS,
    inUse: pinPathsInUse,
  },
  {
    bucket: STORAGE_BUCKETS.music,
    folder: "tracks",
    graceMs: DIRECT_UPLOAD_GRACE_MS,
    inUse: songFilesInUse,
  },
  {
    bucket: STORAGE_BUCKETS.musicInbox,
    folder: "tracks",
    graceMs: DIRECT_UPLOAD_GRACE_MS,
    inUse: songFilesInUse,
  },
  {
    // Gambar inline artikel yang dibuang dari editor/draf tak pernah disimpan.
    bucket: STORAGE_BUCKETS.blog,
    folder: "",
    graceMs: ARTICLE_IMAGE_GRACE_MS,
    names: /^(?:in|cover)-/,
    inUse: articleFilesInUse,
  },
];

/**
 * Telusuri objek tertua lebih dulu, halaman demi halaman, sampai bertemu objek
 * yang masih dalam masa tenggang. Objek yang masih dirujuk (mis. media pending
 * atau ditolak) dilewati, sehingga unggahan terlantar yang lebih baru tetap
 * terjangkau meski ada ratusan objek lama yang sah.
 */
async function sweepTarget(target: SweepTarget, now: number): Promise<number> {
  const { bucket, folder, names } = target;
  const cutoff = now - target.graceMs;
  const prefix = folder ? `${folder}/` : "";
  let offset = 0;
  let removedTotal = 0;

  for (let page = 0; page < SWEEP_MAX_PAGES; page += 1) {
    const objects = await listFiles(bucket, folder, { limit: SWEEP_BATCH, offset });
    // Folder tidak punya id/created_at; hanya objek file yang dinilai.
    const files = objects.flatMap((object) =>
      object.id && object.created_at
        ? [{ name: object.name, createdAt: Date.parse(object.created_at) }]
        : [],
    );
    const stale = files
      .filter((file) => file.createdAt < cutoff && (!names || names.test(file.name)))
      .map((file) => `${prefix}${file.name}`);

    // Bila daftar atau database gagal dibaca, galatnya menghentikan sapuan: tidak ada yang dihapus.
    const referenced = stale.length > 0 ? await target.inUse(stale) : new Set<string>();
    const abandoned = stale.filter((path) => !referenced.has(path));
    const removed = (await removeFiles(bucket, abandoned)) ? abandoned.length : 0;
    removedTotal += removed;

    const reachedFresh = files.some((file) => file.createdAt >= cutoff);
    if (reachedFresh || objects.length < SWEEP_BATCH) break;
    // Objek yang dihapus menggeser daftar; offset maju hanya sebanyak yang tersisa.
    offset += objects.length - removed;
  }
  return removedTotal;
}

/**
 * Bersihkan unggahan yang tidak pernah difinalisasi (tab ditutup, koneksi
 * putus) dan gambar artikel yang tidak lagi dirujuk.
 */
export async function sweepAbandonedUploads(): Promise<void> {
  const now = Date.now();
  const swept = await Promise.all(
    SWEEP_TARGETS.map((target) =>
      attempt(`uploads:sweep ${target.bucket}`, "", () => sweepTarget(target, now)),
    ),
  );
  const total = swept.reduce((sum, result) => sum + (result.ok ? result.data : 0), 0);
  if (total > 0) console.info("[uploads:sweep] objek yatim dibersihkan", { total });
}
