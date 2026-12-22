import { after, NextResponse } from "next/server";
import { z } from "zod";
import {
  isManagedImageKind,
  MANAGED_IMAGE_KINDS,
  MANAGED_IMAGE_SPECS,
} from "@/lib/assets/managed-image-specs";
import { getCurrentAdmin, canAccess } from "@/lib/auth";
import { invalidJsonResponse, rateLimitResponse } from "@/lib/api/responses";
import {
  guardPublicInteraction,
  mutationPrerequisiteResponse,
} from "@/lib/api/public-mutation";
import { createAdminSupabase } from "@/lib/supabase/admin";
import { signUploadTicket } from "@/lib/uploads/ticket";
import { validateUploadDescriptor } from "@/lib/uploads/policy";
import { runScheduledMaintenance } from "@/lib/security/maintenance";
import { readJsonBody } from "@/lib/api/request";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import { getVisitorId } from "@/lib/visitors";

const UPLOAD_KINDS = ["media", "music", "pin-music", ...MANAGED_IMAGE_KINDS] as const;

const schema = z.object({
  kind: z.enum(UPLOAD_KINDS),
  name: z.string().trim().min(1).max(255),
  type: z.string().trim().min(1).max(100),
  size: z.number().int().positive(),
});

/** Kuota lagu kiriman per pengunjung, agar satu WiFi bersama tidak saling menghabiskan. */
async function pinMusicLimitResponse(request: Request): Promise<Response | null> {
  const visitorId = await getVisitorId(true, request.headers);
  if (!visitorId) {
    return NextResponse.json(
      { error: "Terlalu banyak permintaan. Coba lagi sebentar." },
      { status: 429 },
    );
  }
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
  if (!body.ok) return invalidJsonResponse(body);
  const parsed = schema.safeParse(body.data);
  if (!parsed.success) {
    return NextResponse.json({ error: "Data file tidak valid." }, { status: 400 });
  }
  const policy = validateUploadDescriptor(parsed.data);
  if (!policy.ok) {
    return NextResponse.json({ error: policy.error }, { status: 400 });
  }

  const admin = await getCurrentAdmin();
  let source: "public" | "admin" = "public";
  if (parsed.data.kind === "music") {
    if (!admin || !canAccess(admin, "music")) {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    source = "admin";
  } else if (isManagedImageKind(parsed.data.kind)) {
    const spec = MANAGED_IMAGE_SPECS[parsed.data.kind];
    if (!admin || !canAccess(admin, spec.feature)) {
      return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });
    }
    source = "admin";
  } else if (admin && canAccess(admin, "media")) {
    source = "admin";
  } else {
    const guarded = await guardPublicInteraction(
      request,
      RATE_LIMITS.uploadSign,
      "Kamu tidak dapat mengunggah.",
    );
    if (!guarded.ok) return guarded.response;
    if (parsed.data.kind === "pin-music") {
      const limited = await pinMusicLimitResponse(request);
      if (limited) return limited;
    }
  }

  if (source === "admin" && admin) {
    const limited = await consumeRateLimit(
      RATE_LIMITS.adminUpload,
      requestRateLimitIdentity(request.headers, admin.id),
    );
    if (!limited.ok || !limited.allowed) return rateLimitResponse(limited);
  }

  let path: string;
  if (isManagedImageKind(parsed.data.kind)) {
    const spec = MANAGED_IMAGE_SPECS[parsed.data.kind];
    path = `${spec.prefix}${crypto.randomUUID()}.${policy.extension}`;
  } else {
    const isSong = parsed.data.kind === "music" || parsed.data.kind === "pin-music";
    const folder = isSong ? "tracks" : source === "admin" ? "admin" : "public";
    path = `${folder}/${crypto.randomUUID()}.${policy.extension}`;
  }
  const sb = createAdminSupabase();
  const { data, error } = await sb.storage
    .from(policy.bucket)
    .createSignedUploadUrl(path, { upsert: false });
  if (error || !data) {
    console.error("[upload:sign] gagal membuat signed URL", {
      bucket: policy.bucket,
      code: error?.name,
      message: error?.message,
    });
    return NextResponse.json(
      { error: "Penyimpanan belum siap. Periksa bucket Supabase." },
      { status: 503 },
    );
  }

  const ticket = await signUploadTicket({
    kind: parsed.data.kind,
    bucket: policy.bucket,
    path,
    mime: parsed.data.type,
    size: parsed.data.size,
    source,
    ...(source === "admin" && admin ? { adminId: admin.id } : {}),
  });

  // Upload baru adalah momen alami untuk membersihkan upload lama yang ditinggal.
  after(runScheduledMaintenance);

  return NextResponse.json({
    bucket: policy.bucket,
    path,
    signedUrl: data.signedUrl,
    uploadToken: data.token,
    ticket,
  });
}
