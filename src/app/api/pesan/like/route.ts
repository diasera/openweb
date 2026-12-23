import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse, tooManyRequestsResponse } from "@/lib/api/responses";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { likeMessage } from "@/lib/store/messages";
import { ensureVisitorId } from "@/lib/visitors";

const schema = z.object({ id: z.uuid() });

/** POST /api/pesan/like — sukai sebuah pesan anonim, maksimal sekali per pengunjung. */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.messageLike,
    blocked: "Kamu diblokir.",
    schema,
    invalid: "ID tidak valid",
  });
  if (!input.ok) return input.response;

  const visitorId = await ensureVisitorId(request.headers);
  if (!visitorId) return tooManyRequestsResponse();
  const liked = await attempt("messages:like", "Gagal menyukai", () =>
    likeMessage(input.data.id, visitorId),
  );
  if (!liked.ok) return failureResponse(liked);
  const { likes, newlyLiked, isPinned } = liked.data;
  if (newlyLiked) {
    revalidatePath("/pesan");
    if (isPinned) revalidatePath("/");
  }
  return NextResponse.json({ likes });
}
