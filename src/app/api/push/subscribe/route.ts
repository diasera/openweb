import { NextResponse } from "next/server";
import { z } from "zod";
import { readPublicMutation } from "@/lib/api/public-mutation";
import { failureResponse, tooManyRequestsResponse } from "@/lib/api/responses";
import { validatePushSubscriptionPayload } from "@/lib/push/subscriptions";
import { RATE_LIMITS } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { savePushDevice } from "@/lib/store/push";
import { getUserAgent } from "@/lib/utils/request";
import { ensureVisitorId } from "@/lib/visitors";

const schema = z.unknown().transform((body, context) => {
  const device = validatePushSubscriptionPayload(body);
  if (device) return device;
  context.addIssue({ code: "custom", message: "Langganan push tidak valid." });
  return z.NEVER;
});

/** POST /api/push/subscribe — tautkan langganan push per perangkat ke
 *  pengunjung (dipanggil hook lonceng & service worker saat resubscribe). */
export async function POST(request: Request) {
  const input = await readPublicMutation(request, {
    policy: RATE_LIMITS.pushSubscribe,
    blocked: "Kamu tidak dapat mengaktifkan notifikasi.",
    schema,
    maxBytes: 2048,
  });
  if (!input.ok) return input.response;

  const visitorId = await ensureVisitorId(request.headers);
  if (!visitorId) return tooManyRequestsResponse();
  const saved = await attempt("push:subscribe", "Gagal menyimpan langganan push.", () =>
    savePushDevice(visitorId, input.data, getUserAgent(request.headers)),
  );
  return saved.ok ? NextResponse.json({ ok: true }) : failureResponse(saved);
}
