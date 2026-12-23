import "server-only";
import { NextResponse } from "next/server";
import type { RateLimitResult } from "@/lib/security/rate-limit";

const TOO_MANY_REQUESTS = "Terlalu banyak permintaan. Coba lagi sebentar.";

/** Satu bentuk untuk semua kegagalan: pesannya di `error`, sebabnya di kode status. */
export function failureResponse({ error, status }: { error: string; status: number }) {
  return NextResponse.json({ error }, { status });
}

/** Respons tunggal saat endpoint tulis dipanggil sebelum database tersambung. */
export function databaseUnavailableResponse() {
  return failureResponse({ error: "Database belum terhubung (mode demo).", status: 503 });
}

/** Bacaan gagal: sebabnya dicatat di server, pengunjung mendapat pesan yang bisa dicoba lagi. */
export function readFailedResponse(scope: string, cause: unknown, error: string) {
  console.error(`[${scope}] gagal dibaca`, {
    message: cause instanceof Error ? cause.message : String(cause),
  });
  return failureResponse({ error, status: 503 });
}

/** Jatah identitas pengunjung baru untuk jaringan ini sedang habis. */
export function tooManyRequestsResponse() {
  return failureResponse({ error: TOO_MANY_REQUESTS, status: 429 });
}

export function rateLimitResponse(result: RateLimitResult, message = TOO_MANY_REQUESTS) {
  if (!result.ok) return failureResponse({ error: result.error, status: 503 });
  return NextResponse.json(
    { error: message },
    {
      status: 429,
      headers: { "Retry-After": String(result.retryAfterSeconds) },
    },
  );
}
