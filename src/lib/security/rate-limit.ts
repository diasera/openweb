import "server-only";
import { createHmac } from "node:crypto";
import { signingKey } from "@/lib/secrets";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { attempt } from "@/lib/store/job";
import { type Quota, takePublicQuota, takeQuotas } from "@/lib/store/limits";
import { getClientIp } from "@/lib/utils/request";

export interface RateLimitPolicy {
  scope: string;
  limit: number;
  windowSeconds: number;
}

export const RATE_LIMITS = {
  loginPair: { scope: "auth:login-pair", limit: 8, windowSeconds: 15 * 60 },
  // Hanya berlaku untuk perangkat yang belum pernah login sukses sebagai akun ini.
  loginAccount: { scope: "auth:login-account", limit: 50, windowSeconds: 15 * 60 },
  loginIp: { scope: "auth:login-ip", limit: 40, windowSeconds: 15 * 60 },
  // Kuota terisolasi bagi pemegang DEVICE_COOKIE sah agar tidak dikunci NAT/IP bersama.
  loginTrustedDevice: {
    scope: "auth:login-device",
    limit: 15,
    windowSeconds: 15 * 60,
  },
  accountUpdate: {
    scope: "auth:account-update",
    limit: 10,
    windowSeconds: 15 * 60,
  },
  ownerSetup: { scope: "auth:owner-setup", limit: 5, windowSeconds: 60 * 60 },
  comment: { scope: "public:comment", limit: 10, windowSeconds: 5 * 60 },
  message: { scope: "public:message", limit: 5, windowSeconds: 10 * 60 },
  messageLike: { scope: "public:message-like", limit: 60, windowSeconds: 5 * 60 },
  reaction: { scope: "public:reaction", limit: 90, windowSeconds: 5 * 60 },
  // Ditandatangani per file: cukup untuk tiga pin carousel penuh per jam.
  uploadSign: {
    scope: "public:upload-sign",
    limit: UPLOAD_LIMITS.mediaPerPost * 3,
    windowSeconds: 60 * 60,
  },
  // Per pengunjung, di atas kuota uploadSign per jaringan.
  pinMusicSign: { scope: "public:pin-music-sign", limit: 5, windowSeconds: 60 * 60 },
  uploadFinalize: {
    scope: "public:upload-finalize",
    limit: 20,
    windowSeconds: 60 * 60,
  },
  bell: { scope: "public:bell", limit: 30, windowSeconds: 60 * 60 },
  pushSubscribe: {
    scope: "public:push-subscribe",
    limit: 20,
    windowSeconds: 60 * 60,
  },
  search: { scope: "public:search", limit: 90, windowSeconds: 5 * 60 },
  visitorIssue: {
    scope: "public:visitor-issue",
    limit: 30,
    windowSeconds: 60 * 60,
  },
  trackVisitor: {
    scope: "public:track-visitor",
    limit: 60,
    windowSeconds: 60 * 60,
  },
  trackIp: { scope: "public:track-ip", limit: 1000, windowSeconds: 60 * 60 },
  adminUpload: { scope: "admin:upload", limit: 120, windowSeconds: 60 * 60 },
  adminBroadcast: {
    scope: "admin:broadcast",
    limit: 15,
    windowSeconds: 60 * 60,
  },
  // Dipakai sebagai kunci global: sapuan objek yatim paling sering sekali per 15 menit.
  uploadSweep: {
    scope: "maintenance:upload-sweep",
    limit: 1,
    windowSeconds: 15 * 60,
  },
  dataRetention: {
    scope: "maintenance:data-retention",
    limit: 1,
    windowSeconds: 24 * 60 * 60,
  },
} as const satisfies Record<string, RateLimitPolicy>;

export type RateLimitResult =
  | { ok: true; allowed: boolean; retryAfterSeconds: number }
  | { ok: false; error: string };

const UNAVAILABLE = "Layanan perlindungan permintaan sedang tidak tersedia.";

/** Jatah satu identitas; IP dan ID pengunjung hanya tersimpan sebagai hash. */
export async function quotaFor(
  policy: RateLimitPolicy,
  identity: readonly string[],
): Promise<Quota> {
  const keyHash = createHmac("sha256", await signingKey())
    .update(JSON.stringify([policy.scope, ...identity]))
    .digest("hex");
  return { ...policy, keyHash };
}

/** Identitas IP tervalidasi; nilai unknown sengaja berbagi satu kuota aman. */
export function requestRateLimitIdentity(
  headers: Headers,
  ...discriminators: string[]
): string[] {
  return [getClientIp(headers) ?? "unknown", ...discriminators];
}

const toResult = (wait: number): RateLimitResult => ({
  ok: true,
  allowed: wait === 0,
  retryAfterSeconds: wait,
});

/**
 * Pakai satu jatah dari tiap kuota sekaligus; ditolak bila salah satunya habis.
 * Hitungannya di PostgreSQL, bukan di memori proses, karena instance serverless
 * dapat berganti dan berjalan paralel.
 */
export async function consumeRateLimits(
  uses: ReadonlyArray<readonly [policy: RateLimitPolicy, identity: readonly string[]]>,
): Promise<RateLimitResult> {
  const taken = await attempt("security:rate-limit", UNAVAILABLE, async () =>
    takeQuotas(await Promise.all(uses.map(([policy, identity]) => quotaFor(policy, identity)))),
  );
  return taken.ok ? toResult(taken.data) : taken;
}

export const consumeRateLimit = (
  policy: RateLimitPolicy,
  identity: readonly string[],
): Promise<RateLimitResult> => consumeRateLimits([[policy, identity]]);

/**
 * Kuota dan status blokir IP untuk satu aksi publik. Bila tidak bisa dipastikan,
 * aksinya ditolak. Status blokir tidak pernah dipakai saat membaca halaman atau
 * mencatat kunjungan.
 */
export async function checkPublicAccess(
  policy: RateLimitPolicy,
  headers: Headers,
): Promise<{ limit: RateLimitResult; blocked: boolean }> {
  const gate = await attempt("security:public-access", UNAVAILABLE, async () =>
    takePublicQuota(
      await quotaFor(policy, requestRateLimitIdentity(headers)),
      getClientIp(headers),
    ),
  );
  return gate.ok
    ? { limit: toResult(gate.data.wait), blocked: gate.data.blocked }
    : { limit: gate, blocked: true };
}

/** Pesan formulir saat kuotanya habis; `null` = boleh dilanjutkan. */
export function rateLimitError(result: RateLimitResult, reason: string): string | null {
  if (!result.ok) return result.error;
  return result.allowed
    ? null
    : `${reason} Coba lagi dalam ${result.retryAfterSeconds} detik.`;
}
