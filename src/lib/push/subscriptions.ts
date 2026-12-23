import "server-only";
import { isIP } from "node:net";
import type { PushDevice } from "@/lib/store/push";

const MAX_ENDPOINT_LENGTH = 500;
const MAX_KEY_LENGTH = 200;
const P256DH_BYTE_LENGTH = 65;
const AUTH_SECRET_BYTE_LENGTH = 16;

const ALLOWED_PUSH_EXACT_HOSTS: ReadonlySet<string> = new Set([
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
]);

const ALLOWED_PUSH_HOST_SUFFIXES = [
  ".push.googleapis.com",
  ".push.services.mozilla.com",
  ".push.apple.com",
  ".notify.windows.com",
] as const;

function isAllowedPushHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || isIP(host) !== 0) return false;
  if (ALLOWED_PUSH_EXACT_HOSTS.has(host)) return true;
  return ALLOWED_PUSH_HOST_SUFFIXES.some(
    (suffix) => host.endsWith(suffix) && host.length > suffix.length,
  );
}

/**
 * Validasi ketat URL endpoint Web Push (anti-SSRF). Hanya menerima HTTPS port
 * standar (443) tanpa kredensial URL pada domain layanan push resmi browser.
 */
export function normalizePushEndpoint(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_ENDPOINT_LENGTH ||
    /[\u0000-\u001f\u007f]/.test(trimmed)
  ) {
    return null;
  }
  try {
    const url = new URL(trimmed);
    if (
      url.protocol !== "https:" ||
      url.username ||
      url.password ||
      url.port !== "" ||
      url.hash ||
      url.pathname === "/" ||
      !isAllowedPushHost(url.hostname)
    ) {
      return null;
    }
    return url.toString();
  } catch {
    return null;
  }
}

function decodeBase64UrlBytes(raw: unknown): Buffer | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (
    !trimmed ||
    trimmed.length > MAX_KEY_LENGTH ||
    !/^[A-Za-z0-9+/_-]+={0,2}$/.test(trimmed)
  ) {
    return null;
  }
  try {
    const normalized = trimmed.replace(/-/g, "+").replace(/_/g, "/");
    return Buffer.from(normalized, "base64");
  } catch {
    return null;
  }
}

/** Validasi satu pintu payload langganan Web Push dari browser/service worker. */
export function validatePushSubscriptionPayload(body: unknown): PushDevice | null {
  if (!body || typeof body !== "object") return null;
  const candidate = body as {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown } | null;
  };
  const endpoint = normalizePushEndpoint(candidate.endpoint);
  const p256dhBytes = decodeBase64UrlBytes(candidate.keys?.p256dh);
  const authBytes = decodeBase64UrlBytes(candidate.keys?.auth);
  if (
    !endpoint ||
    !p256dhBytes ||
    p256dhBytes.byteLength !== P256DH_BYTE_LENGTH ||
    p256dhBytes[0] !== 0x04 ||
    !authBytes ||
    authBytes.byteLength !== AUTH_SECRET_BYTE_LENGTH
  ) {
    return null;
  }
  return {
    endpoint,
    p256dh: p256dhBytes.toString("base64url"),
    auth: authBytes.toString("base64url"),
  };
}
