import "server-only";
import { guardPublicInteraction } from "@/lib/api/public-mutation";
import { failureResponse, rateLimitResponse } from "@/lib/api/responses";
import { canAccess, getCurrentAdmin } from "@/lib/auth";
import { STORAGE_BUCKETS, UPLOAD_LIMITS } from "@/lib/constants";
import type { AdminAccount, MediaStatus } from "@/lib/db/rows";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import { type PinFile, pinStatusByFiles } from "@/lib/store/pins";
import {
  finalizeStoredUpload,
  type FinalizedStoredUpload,
  finalizeStoredUploads,
  type StoredUploadsFinalizationResult,
} from "@/lib/uploads/finalize";
import { type UploadTicketPayload, verifyUploadTicket } from "@/lib/uploads/ticket";
import { getClientIp } from "@/lib/utils/request";
import { mediaFileUrl, removeUnusedFiles } from "./files";
import type { PinUpload } from "./metadata-schema";

/** Kuota atau gangguan sementara tidak menghapus unggahan; penolakan lain menghapusnya. */
interface GuardFailure {
  response: Response;
  retryable: boolean;
}

export type FinalizeFailure =
  | { ok: false; reason: "guard"; response: Response }
  | {
      ok: false;
      reason: "invalid-descriptor" | "invalid-ticket" | "stored-invalid" | "stored-unavailable";
    };

const toFailure = (
  failure: Extract<StoredUploadsFinalizationResult<GuardFailure>, { ok: false }>,
): FinalizeFailure =>
  failure.reason === "guard"
    ? { ok: false, reason: "guard", response: failure.guard.response }
    : { ok: false, reason: failure.reason };

/** Admin aktif dengan akses media; route edit memeriksanya sebelum membaca body. */
export async function getMediaAdmin(): Promise<AdminAccount | null> {
  const admin = await getCurrentAdmin();
  return admin && canAccess(admin, "media") ? admin : null;
}

async function guardAdminUpload(request: Request, adminId: string): Promise<GuardFailure | null> {
  const limited = await consumeRateLimit(
    RATE_LIMITS.adminUpload,
    requestRateLimitIdentity(request.headers, adminId),
  );
  return limited.ok && limited.allowed
    ? null
    : { response: rateLimitResponse(limited), retryable: true };
}

async function guardPublicUpload(request: Request): Promise<GuardFailure | null> {
  const guarded = await guardPublicInteraction(
    request,
    RATE_LIMITS.uploadFinalize,
    "Kamu tidak dapat mengunggah.",
  );
  return guarded.ok ? null : guarded;
}

/** Hapus unggahan sebuah tiket, kecuali sudah dipakai Pin atau lagu. */
const discardTicket = (ticket: UploadTicketPayload): Promise<void> =>
  removeUnusedFiles(
    ticket.kind === "pin-music"
      ? { urls: [], song: ticket.path }
      : { urls: [mediaFileUrl(ticket.path)], song: null },
  );

const MEDIA_RULES = {
  kind: "media",
  bucket: STORAGE_BUCKETS.mediaInbox,
  // Satu pin = satu pemilik: tiket publik dan admin tidak boleh dicampur.
  acceptBatch: (tickets: UploadTicketPayload[]) =>
    tickets.length <= UPLOAD_LIMITS.mediaPerPost &&
    tickets.every(
      ({ source, adminId }) => source === tickets[0].source && adminId === tickets[0].adminId,
    ),
  acceptDescriptor: ({ mediaType }: { mediaType?: string }) => Boolean(mediaType),
  cleanup: discardTicket,
} as const;

function toPinFiles(
  uploads: readonly PinUpload[],
  finalized: readonly FinalizedStoredUpload[],
): PinFile[] {
  return finalized.map(({ ticket, policy, mimeType }, index) => {
    if (!policy.mediaType) throw new Error("Tipe finalisasi media tidak valid.");
    const { width, height } = uploads[index];
    return {
      type: policy.mediaType,
      url: mediaFileUrl(ticket.path),
      mime_type: mimeType,
      width,
      height,
    };
  });
}

/**
 * Periksa berkas sebuah Pin baru, berurutan (item pertama = sampul). Kuota
 * dihitung sekali per Pin. `admin: null` = kiriman pengunjung.
 */
export async function finalizeNewPin(
  request: Request,
  uploads: readonly PinUpload[],
): Promise<
  | FinalizeFailure
  | { ok: true; files: PinFile[]; admin: AdminAccount | null; ip: string | null }
> {
  const admin = await getMediaAdmin();
  const finalized = await finalizeStoredUploads<GuardFailure>({
    ...MEDIA_RULES,
    tokens: uploads.map((upload) => upload.ticket),
    guard: {
      phase: "after-descriptor",
      run: async ([ticket]) => {
        if (ticket.source === "public") return guardPublicUpload(request);
        if (admin && admin.id === ticket.adminId) return guardAdminUpload(request, admin.id);
        const response = failureResponse({ error: "Sesi admin tidak valid.", status: 403 });
        return { response, retryable: false };
      },
      retainOnFailure: (failure) => failure.retryable,
    },
  });
  if (!finalized.ok) return toFailure(finalized);
  const files = toPinFiles(uploads, finalized.uploads);
  return finalized.uploads[0].ticket.source === "admin"
    ? { ok: true, files, admin, ip: null }
    : { ok: true, files, admin: null, ip: getClientIp(request.headers) };
}

/**
 * Status Pin yang sudah tersimpan dari tiket-tiket ini, bila ada. Formulir
 * mengirim ulang ketika jawabannya hilang di jalan; itu bukan kiriman baru.
 */
export async function sentPinStatus(uploads: readonly PinUpload[]): Promise<MediaStatus | null> {
  const tickets = await Promise.all(uploads.map(({ ticket }) => verifyUploadTicket(ticket)));
  const urls = tickets.flatMap((ticket) =>
    ticket?.kind === "media" ? mediaFileUrl(ticket.path) : [],
  );
  return urls.length === uploads.length ? pinStatusByFiles(urls) : null;
}

/** Periksa berkas tambahan untuk "Edit postingan"; boleh kosong bila susunannya saja yang diubah. */
export async function finalizePinEdit(
  request: Request,
  uploads: readonly PinUpload[],
  admin: AdminAccount,
): Promise<FinalizeFailure | { ok: true; files: PinFile[] }> {
  if (uploads.length === 0) return { ok: true, files: [] };
  const finalized = await finalizeStoredUploads<GuardFailure>({
    ...MEDIA_RULES,
    tokens: uploads.map((upload) => upload.ticket),
    acceptTicket: (ticket) => ticket.source === "admin" && ticket.adminId === admin.id,
    guard: {
      phase: "before-descriptor",
      run: () => guardAdminUpload(request, admin.id),
      retainOnFailure: (failure) => failure.retryable,
    },
  });
  return finalized.ok
    ? { ok: true, files: toPinFiles(uploads, finalized.uploads) }
    : toFailure(finalized);
}

/**
 * Periksa lagu yang diunggah bersama Pin baru. Dipanggil setelah medianya
 * lolos, jadi kuota dan sesinya sudah diperiksa; pemiliknya wajib sama.
 */
export async function finalizePinSong(
  ticket: string,
  admin: AdminAccount | null,
): Promise<FinalizeFailure | { ok: true; path: string; mimeType: string }> {
  const finalized = await finalizeStoredUpload<GuardFailure>({
    token: ticket,
    kind: "pin-music",
    bucket: STORAGE_BUCKETS.musicInbox,
    acceptTicket: ({ source, adminId }) =>
      admin ? source === "admin" && adminId === admin.id : source === "public",
    cleanup: discardTicket,
  });
  return finalized.ok
    ? { ok: true, path: finalized.ticket.path, mimeType: finalized.mimeType }
    : toFailure(finalized);
}

const ticketOf = (value: unknown): unknown =>
  value && typeof value === "object" ? (value as Record<string, unknown>).ticket : null;

/** Tiket dari body yang ditolak: carousel `items[]`, lagu, maupun bentuk lama `ticket`. */
function rejectedTickets(input: unknown): string[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  const body = input as Record<string, unknown>;
  const items = Array.isArray(body.items) ? body.items.slice(0, UPLOAD_LIMITS.mediaPerPost) : [];
  const tickets = [body.ticket, ticketOf(body.music_upload), ...items.map(ticketOf)];
  return [
    ...new Set(
      tickets.flatMap((ticket) =>
        typeof ticket === "string" && ticket && ticket.length <= 4096 ? ticket : [],
      ),
    ),
  ];
}

/**
 * Bersihkan unggahan dari body yang ditolak, selama tiketnya masih dapat
 * dipercaya. `adminId` = hanya boleh menghapus unggahan milik admin itu.
 */
export async function discardRejectedUploads(input: unknown, adminId?: string): Promise<void> {
  const tickets = await Promise.all(rejectedTickets(input).map(verifyUploadTicket));
  await Promise.all(
    tickets.map(async (ticket) => {
      if (ticket?.kind !== "media" && ticket?.kind !== "pin-music") return;
      if (adminId && (ticket.source !== "admin" || ticket.adminId !== adminId)) return;
      await discardTicket(ticket);
    }),
  );
}

/** Respons untuk unggahan yang tidak lolos; `retryVerb` = tindakan yang diminta diulang. */
export function finalizeFailureResponse(failure: FinalizeFailure, retryVerb: string): Response {
  switch (failure.reason) {
    case "guard":
      return failure.response;
    case "invalid-ticket":
      return failureResponse({ error: "Tiket unggahan tidak valid.", status: 401 });
    case "invalid-descriptor":
      return failureResponse({ error: "File media tidak valid.", status: 400 });
    case "stored-invalid":
      return failureResponse({
        error: "Unggahan belum lengkap atau tipe file berubah. Silakan coba lagi.",
        status: 409,
      });
    case "stored-unavailable":
      return failureResponse({
        error: `Penyimpanan belum dapat memverifikasi file. Coba ${retryVerb} lagi.`,
        status: 503,
      });
  }
}
