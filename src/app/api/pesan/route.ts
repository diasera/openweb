import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse } from "@/lib/api/responses";
import { encodeSongfessContent, MAX_SONGFESS_TEXT_LENGTH } from "@/lib/messages/songfess";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { addMessage } from "@/lib/store/messages";
import { requestSender } from "@/lib/utils/request";

const schema = z
  .object({
    content: z
      .string()
      .trim()
      .min(1, "Pesan tidak boleh kosong")
      .max(500, "Maksimal 500 karakter"),
    trackId: z.uuid("ID lagu tidak sah").nullish(),
  })
  .refine(({ content, trackId }) => !trackId || content.length <= MAX_SONGFESS_TEXT_LENGTH, {
    message: `Pesan dengan lampiran lagu maksimal ${MAX_SONGFESS_TEXT_LENGTH} karakter.`,
  });

/** POST /api/pesan — kirim pesan anonim (opsional beserta lampiran lagu Songfess). */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.message,
    blocked: "Kamu tidak dapat mengirim pesan.",
    schema,
    maxBytes: 4 * 1024,
  });
  if (!input.ok) return input.response;
  const { content, trackId = null } = input.data;

  const added = await attempt("messages:add", "Gagal menyimpan pesan", () =>
    addMessage(encodeSongfessContent(content, trackId), trackId, requestSender(request.headers)),
  );
  if (!added.ok) return failureResponse(added);
  revalidatePath("/pesan");
  return NextResponse.json({ ok: true });
}
