import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse } from "@/lib/api/responses";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { addComment } from "@/lib/store/comments";
import { attempt } from "@/lib/store/job";
import { requestSender } from "@/lib/utils/request";

const schema = z.object({
  media_id: z.uuid("Media tidak valid"),
  content: z.string().trim().min(1, "Komentar kosong").max(500, "Maksimal 500 karakter"),
  author_name: z.string().trim().max(60).optional(),
});

/** POST /api/comments — komentar pada pin/media (publik, IP+device dicatat). */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.comment,
    blocked: "Kamu tidak dapat berkomentar.",
    schema,
    maxBytes: 4 * 1024,
  });
  if (!input.ok) return input.response;
  const { media_id: mediaId, content, author_name: authorName } = input.data;

  const added = await attempt("comments:add", "Gagal menyimpan komentar", () =>
    addComment({ mediaId, content, authorName: authorName || null }, requestSender(request.headers)),
  );
  if (!added.ok) return failureResponse(added);
  // Halaman pin di-cache ISR: tanpa ini router.refresh() pengirim masih
  // menerima versi lama dan komentarnya tertahan sebagai "Mengirim…".
  revalidatePath(`/pin/${mediaId}`);
  return NextResponse.json({ ok: true, comment: added.data });
}
