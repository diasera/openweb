import { NextResponse } from "next/server";
import { z } from "zod";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse, tooManyRequestsResponse } from "@/lib/api/responses";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { setBell } from "@/lib/store/visitors";
import { requestSender } from "@/lib/utils/request";
import { ensureVisitorId, readVisitorId } from "@/lib/visitors";

const schema = z.object({ enabled: z.boolean() });

/** POST /api/bell — nyalakan/matikan langganan notifikasi (lonceng). */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.bell,
    blocked: "Kamu tidak dapat mengubah pengaturan notifikasi.",
    schema,
    invalid: "Status tidak valid",
  });
  if (!input.ok) return input.response;
  const { enabled } = input.data;

  // Mematikan lonceng tidak perlu mengalokasikan identitas baru bila belum ada.
  const visitorId = enabled ? await ensureVisitorId(request.headers) : await readVisitorId();
  if (visitorId) {
    const saved = await attempt("visitors:bell", "Gagal mengubah status notifikasi.", () =>
      setBell({ visitorId, ...requestSender(request.headers) }, enabled),
    );
    if (!saved.ok) return failureResponse(saved);
  } else if (enabled) {
    return tooManyRequestsResponse();
  }
  return NextResponse.json({ ok: true, enabled });
}
