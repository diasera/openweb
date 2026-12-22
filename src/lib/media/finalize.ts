import "server-only";

import { NextResponse } from "next/server";
import { canAccess, getCurrentAdmin } from "@/lib/auth";
import { guardPublicInteraction } from "@/lib/api/public-mutation";
import { rateLimitResponse } from "@/lib/api/responses";
import { STORAGE_BUCKETS, UPLOAD_LIMITS } from "@/lib/constants";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import type { AdminAccount, MediaStatus, MediaType } from "@/lib/types/database";
import { removeMusicObjectIfUnused } from "@/lib/music/library";
import {
  finalizeStoredUpload,
  finalizeStoredUploads,
  type FinalizedStoredUpload,
} from "@/lib/uploads/finalize";
import {
  verifyUploadTicket,
  type UploadTicketPayload,
} from "@/lib/uploads/ticket";
import { removeMediaPathIfUnused, storedMediaStatus } from "./upload";

type CreateFinalizeInput = {
  mode: "create";
  request: Request;
  /** Satu tiket per item carousel, berurutan (item pertama = sampul). */
  tokens: readonly string[];
};

type EditFinalizeInput = {
  mode: "edit";
  request: Request;
  /** Item baru (tambahan atau hasil edit foto) untuk pin yang sudah ada. */
  tokens: readonly string[];
  admin: AdminAccount;
};

type GuardFailure = {
  ok: false;
  reason: "guard";
  response: Response;
};

/** Respons guard beserta sifatnya: kuota/gangguan sementara tidak menghapus unggahan. */
type GuardResponse = { response: Response; retryable: boolean };

type CommonFailure =
  | GuardFailure
  | { ok: false; reason: "invalid-ticket" }
  | { ok: false; reason: "invalid-descriptor" }
  | { ok: false; reason: "stored-invalid" | "stored-unavailable" };

export interface FinalizedMediaItem {
  ticket: UploadTicketPayload;
  mediaType: MediaType;
  mimeType: string;
}

type CreateFinalizeResult =
  | CommonFailure
  | { ok: false; reason: "invalid-admin-session" }
  | {
      ok: true;
      /** Urutan sama dengan `tokens`. */
      items: FinalizedMediaItem[];
      source: UploadTicketPayload["source"];
      admin: AdminAccount | null;
      publicIp: string | null;
    };

type EditFinalizeResult =
  | CommonFailure
  | {
      ok: true;
      /** Urutan sama dengan `tokens`; kosong bila editor hanya mengatur ulang. */
      items: FinalizedMediaItem[];
    };

type RejectedFinalizeContext =
  | { mode: "create" }
  | { mode: "edit"; adminId: string };

/** Tiket milik kiriman pin: foto/video maupun lagu yang ikut diunggah. */
function isPinTicket(
  ticket: UploadTicketPayload | null,
): ticket is UploadTicketPayload {
  return (
    (ticket?.kind === "media" && ticket.bucket === STORAGE_BUCKETS.mediaInbox) ||
    (ticket?.kind === "pin-music" && ticket.bucket === STORAGE_BUCKETS.musicInbox)
  );
}

function validToken(value: unknown): string | null {
  return typeof value === "string" && value.length >= 1 && value.length <= 4096
    ? value
    : null;
}

function ticketOf(value: unknown): unknown {
  return value && typeof value === "object" ? (value as Record<string, unknown>).ticket : null;
}

/** Tiket dari body yang ditolak: carousel `items[]`, lagu, maupun bentuk lama `ticket`. */
function rejectedTokens(input: unknown): string[] {
  if (!input || typeof input !== "object" || Array.isArray(input)) return [];
  const body = input as Record<string, unknown>;
  const items = Array.isArray(body.items)
    ? body.items.slice(0, UPLOAD_LIMITS.mediaPerPost)
    : [];
  const tokens = [
    body.ticket,
    ticketOf(body.music_upload),
    ...items.map(ticketOf),
  ].flatMap((value) => validToken(value) ?? []);
  return [...new Set(tokens)];
}

async function cleanupTicket(ticket: UploadTicketPayload): Promise<void> {
  if (ticket.kind === "pin-music") await removeMusicObjectIfUnused(ticket.path, ticket.bucket);
  else await removeMediaPathIfUnused(ticket.path);
}

/** Satu pin maksimal `mediaPerPost` item dan seluruh tiketnya satu pemilik. */
function acceptMediaBatch(tickets: UploadTicketPayload[]): boolean {
  return (
    tickets.length <= UPLOAD_LIMITS.mediaPerPost &&
    tickets.every(
      (ticket) =>
        ticket.source === tickets[0].source &&
        ticket.adminId === tickets[0].adminId,
    )
  );
}

function toMediaItems(uploads: readonly FinalizedStoredUpload[]): FinalizedMediaItem[] {
  return uploads.map((upload) => {
    if (!upload.policy.mediaType) {
      throw new Error("Tipe finalisasi media tidak valid.");
    }
    return {
      ticket: upload.ticket,
      mediaType: upload.policy.mediaType as MediaType,
      mimeType: upload.mimeType,
    };
  });
}

async function adminRateLimitResponse(
  request: Request,
  adminId: string,
): Promise<GuardResponse | null> {
  const limited = await consumeRateLimit(
    RATE_LIMITS.adminUpload,
    requestRateLimitIdentity(request.headers, adminId),
  );
  return !limited.ok || !limited.allowed
    ? { response: rateLimitResponse(limited), retryable: true }
    : null;
}

/** Admin aktif dengan akses media; route edit memeriksanya sebelum membaca body. */
export async function getMediaUploadAdmin(): Promise<AdminAccount | null> {
  const admin = await getCurrentAdmin();
  return admin && canAccess(admin, "media") ? admin : null;
}

/**
 * Bersihkan tiket yang masih dapat dipercaya ketika metadata route ditolak.
 * Tiket edit hanya boleh membersihkan objek milik admin yang sedang aktif.
 */
export async function cleanupRejectedMediaFinalization(
  input: unknown,
  context: RejectedFinalizeContext,
): Promise<void> {
  const tickets = await Promise.all(rejectedTokens(input).map(verifyUploadTicket));
  await Promise.all(
    tickets.map(async (ticket) => {
      if (!isPinTicket(ticket)) return;
      if (
        context.mode === "edit" &&
        (ticket.source !== "admin" || ticket.adminId !== context.adminId)
      ) {
        return;
      }
      await cleanupTicket(ticket);
    }),
  );
}

export function finalizeMediaUpload(
  input: CreateFinalizeInput,
): Promise<CreateFinalizeResult>;
export function finalizeMediaUpload(
  input: EditFinalizeInput,
): Promise<EditFinalizeResult>;

/**
 * Validasi keamanan finalisasi direct-upload. Metadata bisnis dan mutasi record
 * tetap dimiliki route pemanggil.
 */
export async function finalizeMediaUpload(
  input: CreateFinalizeInput | EditFinalizeInput,
): Promise<CreateFinalizeResult | EditFinalizeResult> {
  if (input.mode === "edit") {
    // Hanya mengurutkan/menghapus: tidak ada byte baru yang perlu diverifikasi.
    if (input.tokens.length === 0) return { ok: true, items: [] };
    const finalized = await finalizeStoredUploads<GuardResponse>({
      tokens: input.tokens,
      kind: "media",
      bucket: STORAGE_BUCKETS.mediaInbox,
      acceptTicket: (ticket) =>
        ticket.source === "admin" &&
        ticket.adminId === input.admin.id &&
        canAccess(input.admin, "media"),
      acceptBatch: acceptMediaBatch,
      acceptDescriptor: (policy) => Boolean(policy.mediaType),
      cleanup: cleanupTicket,
      guard: {
        phase: "before-descriptor",
        run: () => adminRateLimitResponse(input.request, input.admin.id),
        retainOnFailure: (failure) => failure.retryable,
      },
    });
    if (!finalized.ok) {
      return finalized.reason === "guard"
        ? { ok: false, reason: "guard", response: finalized.guard.response }
        : finalized;
    }
    return { ok: true, items: toMediaItems(finalized.uploads) };
  }

  type CreateGuardFailure =
    | { kind: "invalid-admin-session" }
    | ({ kind: "response" } & GuardResponse);
  const createContext: {
    current: { admin: AdminAccount | null; publicIp: string | null } | null;
  } = { current: null };
  const finalized = await finalizeStoredUploads<CreateGuardFailure>({
    tokens: input.tokens,
    kind: "media",
    bucket: STORAGE_BUCKETS.mediaInbox,
    // Satu pin = satu pemilik: tiket publik dan admin tidak boleh dicampur.
    acceptBatch: acceptMediaBatch,
    acceptDescriptor: (policy) => Boolean(policy.mediaType),
    cleanup: cleanupTicket,
    guard: {
      phase: "after-descriptor",
      retainOnFailure: (failure) =>
        failure.kind === "response" && failure.retryable,
      // Kuota publik/admin dihitung sekali per pin, bukan per item carousel.
      run: async ([ticket]) => {
        const admin = await getCurrentAdmin();
        let publicIp: string | null = null;
        if (ticket.source === "admin") {
          if (
            !admin ||
            admin.id !== ticket.adminId ||
            !canAccess(admin, "media")
          ) {
            return { kind: "invalid-admin-session" };
          }
          const limited = await adminRateLimitResponse(input.request, admin.id);
          if (limited) return { kind: "response", ...limited };
        } else {
          const guarded = await guardPublicInteraction(
            input.request,
            RATE_LIMITS.uploadFinalize,
            "Kamu tidak dapat mengunggah.",
          );
          if (!guarded.ok) {
            return {
              kind: "response",
              response: guarded.response,
              retryable: guarded.retryable,
            };
          }
          publicIp = guarded.access.ip;
        }
        createContext.current = { admin, publicIp };
        return null;
      },
    },
  });
  if (!finalized.ok) {
    if (finalized.reason !== "guard") return finalized;
    return finalized.guard.kind === "invalid-admin-session"
      ? { ok: false, reason: "invalid-admin-session" }
      : { ok: false, reason: "guard", response: finalized.guard.response };
  }
  const context = createContext.current;
  if (!context) {
    throw new Error("Konteks finalisasi media tidak valid.");
  }
  const items = toMediaItems(finalized.uploads);
  return {
    ok: true,
    items,
    source: items[0].ticket.source,
    admin: context.admin,
    publicIp: context.publicIp,
  };
}

type PinMusicFinalizeResult =
  | { ok: true; path: string; mimeType: string }
  | Exclude<CommonFailure, GuardFailure>;

/**
 * Verifikasi lagu yang diunggah bersama pin. Dipanggil setelah media pinnya
 * lolos, sehingga kuota dan sesi sudah diperiksa; lagu wajib satu pemilik
 * dengan media itu.
 */
export async function finalizePinMusicUpload(
  token: string,
  owner: { source: UploadTicketPayload["source"]; adminId: string | null },
): Promise<PinMusicFinalizeResult> {
  const finalized = await finalizeStoredUpload({
    token,
    kind: "pin-music",
    bucket: STORAGE_BUCKETS.musicInbox,
    acceptTicket: (ticket) =>
      ticket.source === owner.source &&
      (ticket.source === "public" || ticket.adminId === owner.adminId),
    cleanup: cleanupTicket,
  });
  if (finalized.ok) {
    return { ok: true, path: finalized.ticket.path, mimeType: finalized.mimeType };
  }
  // Tanpa guard, kegagalan "guard" tidak mungkin terjadi.
  if (finalized.reason === "guard") throw new Error("Finalisasi lagu tidak memakai guard.");
  return finalized;
}

/**
 * Status Pin yang sudah tersimpan dari tiket-tiket ini, bila ada. Formulir
 * mengirim ulang ketika jawabannya hilang di jalan; itu bukan kiriman baru.
 */
export async function sentMediaStatus(tokens: readonly string[]): Promise<MediaStatus | null> {
  const tickets = await Promise.all(tokens.map(verifyUploadTicket));
  const paths = tickets.flatMap((ticket) => (ticket?.kind === "media" ? ticket.path : []));
  return paths.length === tokens.length ? storedMediaStatus(paths) : null;
}

/**
 * Satu sumber pemetaan respons HTTP kegagalan finalisasi direct-upload media
 * (dipakai bersama oleh POST /api/media dan POST /api/media/[id]/edit).
 */
export function mediaFinalizeErrorResponse(
  failure: Extract<CreateFinalizeResult | EditFinalizeResult, { ok: false }>,
  retryVerb = "finalisasi",
): Response {
  if (failure.reason === "guard") return failure.response;
  if (failure.reason === "invalid-ticket") {
    return NextResponse.json(
      { error: "Tiket unggahan tidak valid." },
      { status: 401 },
    );
  }
  if (failure.reason === "invalid-descriptor") {
    return NextResponse.json(
      { error: "File media tidak valid." },
      { status: 400 },
    );
  }
  if (failure.reason === "invalid-admin-session") {
    return NextResponse.json(
      { error: "Sesi admin tidak valid." },
      { status: 403 },
    );
  }
  return NextResponse.json(
    {
      error:
        failure.reason === "stored-invalid"
          ? "Unggahan belum lengkap atau tipe file berubah. Silakan coba lagi."
          : `Penyimpanan belum dapat memverifikasi file. Coba ${retryVerb} lagi.`,
    },
    { status: failure.reason === "stored-invalid" ? 409 : 503 },
  );
}
