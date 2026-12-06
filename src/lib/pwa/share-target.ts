import { UPLOAD_LIMITS } from "@/lib/constants";

/**
 * Web Share Target: foto/video dari menu "Bagikan" galeri HP (PWA terpasang,
 * Android/Chromium) diterima service worker lalu diteruskan ke Buat Pin.
 * Beberapa file sekaligus langsung menjadi carousel.
 * public/sw.js tidak bisa mengimpor modul ini; nilainya dijaga sama oleh
 * `npm run check:share-target`.
 */
export const SHARE_TARGET = {
  action: "/buat/terima",
  fileField: "media",
  cacheName: "shared-media-v1",
  cacheEntry: "/buat/berbagi",
  resultParam: "berbagi",
  maxFiles: UPLOAD_LIMITS.mediaPerPost,
  maxFileBytes: UPLOAD_LIMITS.videoMaxBytes,
  ttlMs: 15 * 60 * 1000,
} as const;

function decodeSafeFileName(raw: string | null): string {
  if (!raw) return "berbagi";
  try {
    return decodeURIComponent(raw).slice(0, 200) || "berbagi";
  } catch {
    return "berbagi";
  }
}

/** Urutan entri: `/buat/berbagi/<n>`; entri tunggal versi lama tetap dibaca. */
function sharedEntryOrder(url: string): number | null {
  const { pathname } = new URL(url, "http://local");
  if (pathname === SHARE_TARGET.cacheEntry) return 0;
  const match = pathname.match(/\/(\d+)$/);
  return pathname.startsWith(`${SHARE_TARGET.cacheEntry}/`) && match
    ? Number(match[1])
    : null;
}

export interface SharedTargetPayload {
  files: File[];
  title: string | null;
  text: string | null;
}

/** Ambil (sekali pakai) file + judul/teks yang dititipkan service worker. */
export async function takeSharedPayload(): Promise<SharedTargetPayload> {
  if (typeof caches === "undefined") {
    return { files: [], title: null, text: null };
  }
  const cache = await caches.open(SHARE_TARGET.cacheName);
  const allKeys = await cache.keys();
  const metaRequest = allKeys.find(
    (request) =>
      new URL(request.url, "http://local").pathname ===
      `${SHARE_TARGET.cacheEntry}/meta`,
  );
  const entries = allKeys
    .flatMap((request) => {
      const order = sharedEntryOrder(request.url);
      return order === null ? [] : [{ request, order }];
    })
    .toSorted((a, b) => a.order - b.order);

  const now = Date.now();
  const bounded = entries.slice(0, SHARE_TARGET.maxFiles);
  let title: string | null = null;
  let text: string | null = null;

  try {
    if (metaRequest) {
      const metaResponse = await cache.match(metaRequest);
      if (metaResponse) {
        const sharedAt = Number(metaResponse.headers.get("X-Shared-At") ?? "0");
        if (!(sharedAt > 0 && now - sharedAt > SHARE_TARGET.ttlMs)) {
          const parsed = (await metaResponse.json().catch(() => null)) as {
            title?: unknown;
            text?: unknown;
          } | null;
          if (typeof parsed?.title === "string" && parsed.title.trim()) {
            title = parsed.title.trim().slice(0, 120);
          }
          if (typeof parsed?.text === "string" && parsed.text.trim()) {
            text = parsed.text.trim().slice(0, 500);
          }
        }
      }
    }

    const files = await Promise.all(
      bounded.map(async ({ request }) => {
        const response = await cache.match(request);
        if (!response) return null;
        const sharedAt = Number(response.headers.get("X-Shared-At") ?? "0");
        if (sharedAt > 0 && now - sharedAt > SHARE_TARGET.ttlMs) return null;
        const blob = await response.blob();
        if (blob.size <= 0 || blob.size > SHARE_TARGET.maxFileBytes) return null;
        const name = decodeSafeFileName(response.headers.get("X-File-Name"));
        return new File([blob], name, {
          type: blob.type || response.headers.get("Content-Type") || "",
        });
      }),
    );
    return {
      files: files.filter((file): file is File => file !== null),
      title,
      text,
    };
  } finally {
    await Promise.all([
      ...entries.map(({ request }) => cache.delete(request)),
      ...(metaRequest ? [cache.delete(metaRequest)] : []),
    ]);
  }
}

/** Ambil (sekali pakai) seluruh file yang dititipkan service worker, berurutan. */
export async function takeSharedFiles(): Promise<File[]> {
  const payload = await takeSharedPayload();
  return payload.files;
}
