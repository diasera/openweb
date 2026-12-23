import { NextResponse } from "next/server";
import { z } from "zod";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { readJsonBody } from "@/lib/api/request";
import { failureResponse, rateLimitResponse } from "@/lib/api/responses";
import { finalizeManagedImageTicket } from "@/lib/assets/managed-images";
import { canAccess, getCurrentAdmin } from "@/lib/auth";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";

const ticketSchema = z.object({
  ticket: z.string().trim().min(1).max(4096),
});

/**
 * POST /api/blog-image — finalisasi gambar inline artikel (khusus admin blog).
 * Byte gambar dikirim browser langsung ke Storage via /api/uploads/sign; route
 * ini hanya memverifikasi tiket dan magic-bytes objek di Storage.
 */
export async function POST(request: Request) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const admin = await getCurrentAdmin();
  if (!admin || !canAccess(admin, "blog")) {
    return failureResponse({ error: "Tidak diizinkan", status: 403 });
  }

  const limited = await consumeRateLimit(
    RATE_LIMITS.adminUpload,
    requestRateLimitIdentity(request.headers, admin.id),
  );
  if (!limited.ok || !limited.allowed) return rateLimitResponse(limited);

  const body = await readJsonBody(request, 8 * 1024);
  if (!body.ok) return failureResponse(body);
  const parsed = ticketSchema.safeParse(body.data);
  if (!parsed.success) {
    return failureResponse({ error: "Tiket unggahan gambar tidak valid.", status: 400 });
  }

  // Objek inline ikut siklus hidup artikel: dibersihkan saat tak lagi dirujuk.
  const finalized = await finalizeManagedImageTicket("blog-inline", parsed.data.ticket, admin.id);
  if (!finalized.ok) return failureResponse({ error: finalized.error, status: 400 });
  return NextResponse.json({ url: finalized.asset.url });
}
