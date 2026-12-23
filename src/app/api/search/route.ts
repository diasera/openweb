import { NextResponse } from "next/server";
import { failureResponse, rateLimitResponse, readFailedResponse } from "@/lib/api/responses";
import { searchSiteContent } from "@/lib/data";
import { hasDatabase } from "@/lib/db";
import {
  consumeRateLimit,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";

const MAX_QUERY = 80;

/** GET /api/search?q= — pencarian satu kotak untuk pencarian cepat Kapsul Atas. */
export async function GET(request: Request) {
  // Mode demo mencari data statis di memori; kuota butuh tabel rate_limits.
  if (hasDatabase()) {
    const limited = await consumeRateLimit(
      RATE_LIMITS.search,
      requestRateLimitIdentity(request.headers),
    );
    if (!limited.ok || !limited.allowed) return rateLimitResponse(limited);
  }

  const query = new URL(request.url).searchParams.get("q") ?? "";
  if (query.trim().length > MAX_QUERY) {
    return failureResponse({ error: "Kata kunci terlalu panjang.", status: 400 });
  }

  try {
    return NextResponse.json({ results: await searchSiteContent(query) });
  } catch (error) {
    return readFailedResponse("search", error, "Pencarian sedang bermasalah. Coba lagi sebentar.");
  }
}
