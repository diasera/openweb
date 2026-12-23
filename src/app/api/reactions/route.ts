import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse, tooManyRequestsResponse } from "@/lib/api/responses";
import { reactionToggleSchema } from "@/lib/reactions/schema";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { toggleReaction } from "@/lib/store/reactions";
import { ensureVisitorId } from "@/lib/visitors";

/**
 * POST /api/reactions — pasang atau cabut 1 reaksi emoji cepat pada pin galeri
 * atau artikel blog (maks 1 per pengunjung per emoji per konten).
 */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.reaction,
    blocked: "Kamu diblokir dari memberikan reaksi.",
    schema: reactionToggleSchema,
    invalid: "Input reaksi tidak valid",
  });
  if (!input.ok) return input.response;

  const visitorId = await ensureVisitorId(request.headers);
  if (!visitorId) return tooManyRequestsResponse();
  const { kind, id, emoji } = input.data;
  const toggled = await attempt("reactions:toggle", "Gagal menyimpan reaksi", () =>
    toggleReaction({ kind, id }, visitorId, emoji),
  );
  if (!toggled.ok) return failureResponse(toggled);
  const { active, total, slug } = toggled.data;
  revalidatePath(slug ? `/blog/${slug}` : `/pin/${id}`);
  return NextResponse.json({ emoji, active, total });
}
