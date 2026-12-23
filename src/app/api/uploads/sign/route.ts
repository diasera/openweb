import { after, NextResponse } from "next/server";
import { z } from "zod";
import { guardPublicInteraction, mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { readJsonBody } from "@/lib/api/request";
import {
  failureResponse,
  rateLimitResponse,
  tooManyRequestsResponse,
} from "@/lib/api/responses";
import {
  isManagedImageKind,
  MANAGED_IMAGE_KINDS,
  MANAGED_IMAGE_SPECS,
} from "@/lib/assets/managed-image-specs";
import { canAccess, getCurrentAdmin } from "@/lib/auth";
import { storageKey } from "@/lib/secrets";
import { runScheduledMaintenance } from "@/lib/security/maintenance";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import { createUploadUrl, UPLOADS_NOT_READY } from "@/lib/storage";
import { newUploadPath, validateUploadDescriptor } from "@/lib/uploads/policy";
import { signUploadTicket } from "@/lib/uploads/ticket";
import type { DirectUploadKind } from "@/lib/uploads/types";
import { ensureVisitorId } from "@/lib/visitors";

const UPLOAD_KINDS = ["media", "music", "pin-music", ...MANAGED_IMAGE_KINDS] as const;

const schema = z.object({
  kind: z.enum(UPLOAD_KINDS),
  name: z.string().trim().min(1).max(255),
  type: z.string().trim().min(1).max(100),
  size: z.number().int().positive(),
});

/** Fitur yang wajib dimiliki pengunggah; `null` = pengunjung pun boleh mengirim. */
function requiredFeature(kind: DirectUploadKind) {
  if (kind === "music") return "music";
  return isManagedImageKind(kind) ? MANAGED_IMAGE_SPECS[kind].feature : null;
}

/** Kuota pengunjung: per jaringan, dan khusus lagu juga per pengunjung. */
async function publicUploadRefusal(
  request: Request,
  kind: DirectUploadKind,
): Promise<Response | null> {
  const guarded = await guardPublicInteraction(
    request,
    RATE_LIMITS.uploadSign,
    "Kamu tidak dapat mengunggah.",
  );
  if (!guarded.ok) return guarded.response;
  if (kind !== "pin-music") return null;

  // Supaya satu WiFi bersama tidak saling menghabiskan jatah lagu.
  const visitorId = await ensureVisitorId(request.headers);
  if (!visitorId) return tooManyRequestsResponse();
  const limited = await consumeRateLimit(RATE_LIMITS.pinMusicSign, [visitorId]);
  if (limited.ok && limited.allowed) return null;
  return rateLimitResponse(
    limited,
    "Batas unggah lagu tercapai. Pilih lagu dari pustaka atau coba lagi dalam satu jam.",
  );
}

/** Memberi izin upload untuk satu path acak; byte file tidak pernah masuk Vercel. */
export async function POST(request: Request) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const body = await readJsonBody(request, 2 * 1024);
  if (!body.ok) return failureResponse(body);
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) return failureResponse({ error: "Data file tidak valid.", status: 400 });
  const { kind, type: mime, size } = parsed.data;
  const policy = validateUploadDescriptor(parsed.data);
  if (!policy.ok) return failureResponse({ error: policy.error, status: 400 });

  const session = await getCurrentAdmin();
  const feature = requiredFeature(kind);
  const admin = session && canAccess(session, feature ?? "media") ? session : null;
  if (feature && !admin) return failureResponse({ error: "Tidak diizinkan.", status: 403 });
  if (admin) {
    const limited = await consumeRateLimit(
      RATE_LIMITS.adminUpload,
      requestRateLimitIdentity(request.headers, admin.id),
    );
    if (!limited.ok || !limited.allowed) return rateLimitResponse(limited);
  } else {
    const refusal = await publicUploadRefusal(request, kind);
    if (refusal) return refusal;
  }

  if (!(await storageKey())) return failureResponse({ error: UPLOADS_NOT_READY, status: 503 });
  const { bucket, extension } = policy;
  const path = newUploadPath(kind, extension, admin ? "admin" : "public");
  const upload = await createUploadUrl(bucket, path);
  if (!upload) {
    return failureResponse({
      error: "Penyimpanan sedang tidak bisa dihubungi. Coba lagi sebentar lagi.",
      status: 503,
    });
  }
  const ticket = await signUploadTicket({
    kind,
    bucket,
    path,
    mime,
    size,
    ...(admin ? { source: "admin", adminId: admin.id } : { source: "public" }),
  });

  // Upload baru adalah momen alami untuk membersihkan upload lama yang ditinggal.
  after(runScheduledMaintenance);

  return NextResponse.json({
    bucket,
    path,
    signedUrl: upload.signedUrl,
    uploadToken: upload.token,
    ticket,
  });
}
