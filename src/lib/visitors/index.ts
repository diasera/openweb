import "server-only";
import { cookies } from "next/headers";
import { isBellEnabled } from "@/lib/admin";
import { signVisitorToken, verifyVisitorToken, VISITOR_MAX_AGE } from "@/lib/auth/session";
import { VISITOR_COOKIE } from "@/lib/constants";
import { hasDatabase } from "@/lib/db";
import {
  consumeRateLimit,
  quotaFor,
  RATE_LIMITS,
  requestRateLimitIdentity,
} from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { recordVisit } from "@/lib/store/visitors";
import { requestSender } from "@/lib/utils/request";

/**
 * ID pengunjung dari cookie bertanda tangan HMAC. Cookie UUID polos tanpa tanda
 * tangan ditolak agar pengunjung tidak dapat memalsukan `visitor_id` orang lain
 * (IDOR) atau memutar identitas acak.
 */
export async function readVisitorId(): Promise<string | null> {
  return verifyVisitorToken((await cookies()).get(VISITOR_COOKIE)?.value);
}

/** ID pengunjung ini, atau yang baru selama jatah identitas jaringannya masih ada. */
export async function ensureVisitorId(headers: Headers): Promise<string | null> {
  const existing = await readVisitorId();
  if (existing) return existing;

  const issued = await consumeRateLimit(
    RATE_LIMITS.visitorIssue,
    requestRateLimitIdentity(headers),
  );
  if (!issued.ok || !issued.allowed) return null;

  const visitorId = crypto.randomUUID();
  const signed = await signVisitorToken(visitorId);
  if (!signed) return null;
  (await cookies()).set(VISITOR_COOKIE, signed, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: VISITOR_MAX_AGE,
  });
  return visitorId;
}

/** Catat kunjungan; kegagalannya hanya dicatat, halamannya tetap terbuka. */
export async function trackVisit(visitorId: string, headers: Headers): Promise<void> {
  await attempt("visitors:track", "", async () =>
    recordVisit(
      { visitorId, ...requestSender(headers) },
      await Promise.all([
        quotaFor(RATE_LIMITS.trackVisitor, [visitorId]),
        quotaFor(RATE_LIMITS.trackIp, requestRateLimitIdentity(headers)),
      ]),
    ),
  );
}

/** Status lonceng pengunjung saat ini (untuk render awal tombol). */
export async function getBellState(): Promise<boolean> {
  if (!hasDatabase()) return false;
  const visitorId = await readVisitorId();
  return visitorId ? isBellEnabled(visitorId) : false;
}
