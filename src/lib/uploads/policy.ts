import {
  formatUploadLimit,
  STORAGE_BUCKETS,
  uploadMaxBytes,
} from "@/lib/constants";
import {
  isManagedImageKind,
  MANAGED_IMAGE_SPECS,
} from "@/lib/assets/managed-image-specs";
import {
  resolveMediaFormat,
  storageFormatForMime,
  type MediaFormatKind,
} from "@/lib/media-formats/registry";
import type { DirectUploadKind, UploadDescriptor } from "./types";

/**
 * Semua objek upload memakai nama unik dan `upsert: false`, sehingga URL lama
 * tidak pernah diam-diam menunjuk isi baru. Satu TTL panjang aman dipakai oleh
 * upload server, signed PUT, dan TUS agar aset publik tidak terus diambil ulang.
 */
export const PUBLIC_UPLOAD_CACHE_CONTROL = String(365 * 24 * 60 * 60);

export type UploadPolicyResult =
  | {
      ok: true;
      bucket: string;
      extension: string;
      mediaType?: "photo" | "video";
    }
  | { ok: false; error: string };

/** Satu kebijakan ukuran/MIME untuk validasi browser dan server penandatangan. */
export function validateUploadDescriptor(
  descriptor: UploadDescriptor,
): UploadPolicyResult {
  if (!Number.isSafeInteger(descriptor.size) || descriptor.size <= 0) {
    return { ok: false, error: "Ukuran file tidak valid." };
  }

  if (descriptor.kind === "music") {
    const resolved = resolveMediaFormat(descriptor, ["audio"]);
    if (!resolved.ok) return resolved;
    const format = storageFormatForMime("audio", descriptor.type);
    if (!format || format.id !== resolved.format.id) {
      return {
        ok: false,
        error: "Audio perlu dinormalisasi ke format web sebelum diunggah.",
      };
    }
    const maxBytes = uploadMaxBytes("audio");
    if (descriptor.size > maxBytes) {
      return {
        ok: false,
        error: `Audio terlalu besar (maks ${formatUploadLimit(maxBytes)}).`,
      };
    }
    return {
      ok: true,
      bucket: STORAGE_BUCKETS.music,
      extension: format.storageExtension,
    };
  }

  if (isManagedImageKind(descriptor.kind)) {
    const resolved = resolveMediaFormat(descriptor, ["image"]);
    if (!resolved.ok) return resolved;
    const format = storageFormatForMime("image", descriptor.type);
    if (!format || format.id !== resolved.format.id) {
      return {
        ok: false,
        error: "Gambar perlu dinormalisasi ke format web sebelum diunggah.",
      };
    }
    const maxBytes = uploadMaxBytes("image");
    if (descriptor.size > maxBytes) {
      return {
        ok: false,
        error: `Gambar terlalu besar (maks ${formatUploadLimit(maxBytes)}).`,
      };
    }
    return {
      ok: true,
      bucket: MANAGED_IMAGE_SPECS[descriptor.kind].bucket,
      extension: format.storageExtension,
      mediaType: "photo",
    };
  }

  const resolved = resolveMediaFormat(descriptor, ["image", "video"]);
  if (!resolved.ok) return resolved;
  const mediaKind: MediaFormatKind = resolved.format.kind;
  const format = storageFormatForMime(mediaKind, descriptor.type);
  if (!format || format.id !== resolved.format.id) {
    return {
      ok: false,
      error: "Media perlu dinormalisasi ke format web sebelum diunggah.",
    };
  }
  const isVideo = mediaKind === "video";
  const maxBytes = uploadMaxBytes(mediaKind);
  if (descriptor.size > maxBytes) {
    return {
      ok: false,
      error: `File terlalu besar (maks ${formatUploadLimit(maxBytes)}).`,
    };
  }
  return {
    ok: true,
    // Direct upload media selalu mendarat di inbox privat; publikasi terjadi
    // saat moderasi/finalisasi admin memindahkannya ke bucket publik.
    bucket: STORAGE_BUCKETS.mediaInbox,
    extension: format.storageExtension,
    mediaType: isVideo ? "video" : "photo",
  };
}

export function descriptorFromFile(
  kind: DirectUploadKind,
  file: File,
): UploadDescriptor {
  return { kind, name: file.name, type: file.type, size: file.size };
}

/** Kebijakan gambar tunggal untuk field aset, avatar, cover, dan isi artikel. */
export function validateImageFile(file: File): UploadPolicyResult {
  const result = validateUploadDescriptor(descriptorFromFile("media", file));
  if (!result.ok) return result;
  if (result.mediaType !== "photo") {
    return { ok: false, error: "File harus berupa gambar yang didukung." };
  }
  return result;
}
