import "server-only";

import {
  MANAGED_IMAGE_SPECS,
  type ManagedImageKind,
} from "./managed-image-specs";
import { headerMatchesFormat, inspectBlobHeader } from "@/lib/media-formats";
import {
  consumeRateLimit,
  RATE_LIMITS,
} from "@/lib/security/rate-limit";
import { removeFiles, storeFile } from "@/lib/storage";
import { publicFilePath, publicFileUrl } from "@/lib/storage/address.mts";
import { finalizeStoredUpload } from "@/lib/uploads/finalize";
import {
  descriptorFromFile,
  newUploadPath,
  validateUploadDescriptor,
} from "@/lib/uploads/policy";
import { UUID_REGEX_SOURCE } from "@/lib/utils/id";

export type { ManagedImageKind } from "./managed-image-specs";

export type ManagedImageAsset = {
  kind: ManagedImageKind;
  url: string;
};

type UploadManagedImageResult =
  | { ok: true; asset: ManagedImageAsset }
  | { ok: false; error: string };

type ResolveManagedImageResult =
  | { ok: true; asset?: ManagedImageAsset }
  | { ok: false; error: string };

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Ambil path hanya dari public URL Supabase yang benar-benar dimiliki bucket
 * dan pola nama aplikasi. URL eksternal, nested path, serta path traversal
 * sengaja ditolak sebelum operasi hapus menyentuh Storage.
 */
function trustedManagedPath(kind: ManagedImageKind, rawUrl: string): string | null {
  const spec = MANAGED_IMAGE_SPECS[kind];
  const path = publicFilePath(spec.bucket, rawUrl);
  if (!path || path.includes("/")) return null;

  const expected = new RegExp(
    `^${escapeRegExp(spec.prefix)}${UUID_REGEX_SOURCE}\\.[a-z0-9]{1,10}$`,
    "i",
  );
  return expected.test(path) ? path : null;
}

/** Apakah URL ini objek milik aplikasi untuk jenis gambar tersebut? */
export function isManagedImageUrl(kind: ManagedImageKind, url: string): boolean {
  return trustedManagedPath(kind, url) !== null;
}

/** Simpan gambar kecil yang terlanjur dikirim bersama formulirnya. */
async function uploadManagedImage(
  kind: ManagedImageKind,
  file: File,
  adminId: string,
): Promise<UploadManagedImageResult> {
  const limited = await consumeRateLimit(RATE_LIMITS.adminUpload, [adminId]);
  if (!limited.ok) return { ok: false, error: limited.error };
  if (!limited.allowed) {
    return {
      ok: false,
      error: `Kuota unggah admin tercapai. Coba lagi dalam ${limited.retryAfterSeconds} detik.`,
    };
  }
  const policy = validateUploadDescriptor(descriptorFromFile(kind, file));
  if (!policy.ok) return policy;
  const { bucket, format, extension } = policy;
  if (!headerMatchesFormat(format, await inspectBlobHeader(file))) {
    return { ok: false, error: "Isi file tidak cocok dengan format gambar." };
  }
  const path = newUploadPath(kind, extension, "admin");
  if (!(await storeFile(bucket, path, file, format.canonicalMime))) {
    return { ok: false, error: "Gagal mengunggah gambar" };
  }
  return { ok: true, asset: { kind, url: publicFileUrl(bucket, path) } };
}

/**
 * Verifikasi tiket direct signed upload untuk gambar admin: memastikan tiket
 * milik admin aktif, cocok bucket/kind/prefix, dan signature magic-bytes di
 * Storage benar-benar gambar yang valid.
 */
export async function finalizeManagedImageTicket(
  kind: ManagedImageKind,
  ticketToken: string,
  adminId: string,
): Promise<UploadManagedImageResult> {
  const spec = MANAGED_IMAGE_SPECS[kind];
  const finalized = await finalizeStoredUpload({
    kind,
    bucket: spec.bucket,
    token: ticketToken,
    acceptTicket: (ticket) =>
      ticket.source === "admin" &&
      ticket.adminId === adminId &&
      ticket.path.startsWith(spec.prefix) &&
      !ticket.path.includes("/"),
    acceptDescriptor: (policy) => policy.mediaType === "photo",
    cleanup: async (ticket) => {
      await removeFiles(ticket.bucket, [ticket.path]);
    },
  });
  if (!finalized.ok) {
    if (finalized.reason === "invalid-ticket") {
      return { ok: false, error: "Tiket unggahan gambar tidak valid atau kedaluwarsa." };
    }
    if (finalized.reason === "invalid-descriptor") {
      return {
        ok: false,
        error: finalized.policy.ok ? "File harus berupa gambar yang didukung." : finalized.policy.error,
      };
    }
    if (finalized.reason === "stored-invalid") {
      return { ok: false, error: "Isi file gambar tidak valid atau gagal diverifikasi." };
    }
    return {
      ok: false,
      error: "Penyimpanan belum dapat memverifikasi gambar. Coba simpan lagi.",
    };
  }
  return {
    ok: true,
    asset: {
      kind,
      url: publicFileUrl(spec.bucket, finalized.ticket.path),
    },
  };
}

/**
 * Resolusi satu pintu gambar dari FormData Server Action: utamakan tiket
 * direct upload (`${formKey}_ticket`) agar byte besar tidak lewat Server Action,
 * dengan fallback file kecil demi kompatibilitas.
 */
export async function resolveManagedImageFromForm(
  kind: ManagedImageKind,
  formData: FormData,
  formKey: string,
  adminId: string,
): Promise<ResolveManagedImageResult> {
  const rawTicket = formData.get(`${formKey}_ticket`);
  if (typeof rawTicket === "string" && rawTicket.trim().length > 0) {
    return finalizeManagedImageTicket(kind, rawTicket.trim(), adminId);
  }
  const file = formData.get(formKey);
  if (file instanceof File && file.size > 0) {
    return uploadManagedImage(kind, file, adminId);
  }
  return { ok: true };
}

/**
 * Hapus best-effort dan fail-closed: bila pemeriksaan referensi gagal, objek
 * dipertahankan. Pemanggil wajib menjalankan ini setelah mutasi DB berhasil,
 * atau untuk rollback upload baru yang mutasi DB-nya gagal.
 */
export async function removeManagedImageIfUnused(
  asset: ManagedImageAsset,
  isReferenced: (url: string) => Promise<boolean>,
): Promise<boolean> {
  const path = trustedManagedPath(asset.kind, asset.url);
  if (!path) return false;

  try {
    if (await isReferenced(asset.url)) return false;
  } catch (error) {
    console.warn("[managed-image:cleanup] pemeriksaan referensi gagal", {
      kind: asset.kind,
      cause: error instanceof Error ? error.message : String(error),
    });
    return false;
  }

  return removeFiles(MANAGED_IMAGE_SPECS[asset.kind].bucket, [path]);
}

export async function removeManagedImagesIfUnused(
  assets: readonly ManagedImageAsset[],
  isReferenced: (url: string) => Promise<boolean>,
): Promise<void> {
  const uniqueAssets = [
    ...new Map(
      assets.map((asset) => [`${asset.kind}\0${asset.url}`, asset] as const),
    ).values(),
  ];
  await Promise.all(
    uniqueAssets.map((asset) =>
      removeManagedImageIfUnused(asset, isReferenced),
    ),
  );
}
