import { afterEach, describe, expect, it } from "vitest";
import {
  articleImageSources,
  normalizeArticleHtml,
  normalizeArticleJson,
} from "@/lib/blog/content";
import {
  normalizePushEndpoint,
  validatePushSubscriptionPayload,
} from "@/lib/push/subscriptions";
import { getClientIp } from "@/lib/utils/request";
import {
  normalizeArticleResourceHref,
  normalizeNotificationHref,
} from "@/lib/utils/url";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  for (const key of ["VERCEL", "CF_PAGES", "TRUSTED_PROXY", "TRUSTED_PROXY_HOPS"]) {
    if (ORIGINAL_ENV[key] === undefined) delete process.env[key];
    else process.env[key] = ORIGINAL_ENV[key];
  }
});

describe("normalizeArticleHtml & normalizeArticleJson", () => {
  it("membuang skrip XSS, event handler, dan skema berbahaya", () => {
    const dirty = [
      `<p>Halo&nbsp;dunia<script>alert(1)</script></p>`,
      `<a href="javascript:alert(1)" target="_blank">Klik</a>`,
      `<a href="https://contoh.id/info" target="_blank">Aman</a>`,
      `<img src="data:text/html,<script>x</script>" onerror="alert(2)" alt="bad" />`,
      `<img src="https://cdn.contoh.id/foto.webp" alt="foto" />`,
      `<aside data-callout="danger">Catatan</aside>`,
      `<pre><code class="language-ts evil-class">const x = 1;</code></pre>`,
    ].join("");

    const clean = normalizeArticleHtml(dirty);
    expect(clean).not.toContain("<script");
    expect(clean).not.toContain("javascript:");
    expect(clean).not.toContain("onerror");
    expect(clean).not.toContain("data:text/html");
    expect(clean).not.toContain("evil-class");
    expect(clean).toContain("Halo dunia");
    expect(clean).toContain(
      `<a href="https://contoh.id/info" target="_blank" rel="noopener noreferrer">Aman</a>`,
    );
    expect(clean).toContain(`class="language-ts"`);
    expect(articleImageSources(clean)).toEqual(["https://cdn.contoh.id/foto.webp"]);
  });

  it("menolak dokumen JSON tidak valid dan membersihkan properti berbahaya", () => {
    expect(normalizeArticleJson({ type: "not-doc" })).toBeNull();

    const doc = JSON.parse(
      `{"type":"doc","content":[{"type":"paragraph","attrs":{"href":"javascript:alert(1)","__proto__":{"polluted":true}},"content":[{"type":"text","text":"Aman\\u00a0sekali"}]}]}`,
    );
    const cleaned = normalizeArticleJson(doc) as {
      type: string;
      content: Array<{ attrs?: Record<string, unknown>; content?: Array<{ text?: string }> }>;
    };

    expect(cleaned).not.toBeNull();
    expect(cleaned.content[0]?.attrs?.href).toBe("");
    expect(Object.prototype.hasOwnProperty.call(cleaned.content[0]?.attrs ?? {}, "__proto__")).toBe(
      false,
    );
    expect(cleaned.content[0]?.content?.[0]?.text).toBe("Aman sekali");
  });
});

describe("URL sanitizers", () => {
  it("normalizeArticleResourceHref hanya mengizinkan path aman & skema tepercaya", () => {
    expect(normalizeArticleResourceHref("javascript:alert(1)")).toBe("");
    expect(normalizeArticleResourceHref("data:image/svg+xml,<svg/>", { image: true })).toBe("");
    expect(normalizeArticleResourceHref("//evil.example/a")).toBe("");
    expect(normalizeArticleResourceHref("/\\evil.example/a")).toBe("");
    expect(normalizeArticleResourceHref("https://user:pass@evil.example/")).toBe("");
    expect(normalizeArticleResourceHref("mailto:tim@contoh.id")).toBe("mailto:tim@contoh.id");
    expect(normalizeArticleResourceHref("mailto:tim@contoh.id", { image: true })).toBe("");
    expect(normalizeArticleResourceHref("/galeri?cat=acara#top")).toBe("/galeri?cat=acara#top");
    expect(normalizeArticleResourceHref("contoh.id/blog", { autoHttps: true })).toBe(
      "https://contoh.id/blog",
    );
  });

  it("normalizeNotificationHref menolak HTTP biasa, protocol-relative, dan skema aktif", () => {
    expect(normalizeNotificationHref("/agenda?tab=aktif")).toBe("/agenda?tab=aktif");
    expect(normalizeNotificationHref("https://komunitas.example/info")).toBe(
      "https://komunitas.example/info",
    );
    expect(normalizeNotificationHref("http://komunitas.example/info")).toBeNull();
    expect(normalizeNotificationHref("javascript:void(0)")).toBeNull();
    expect(normalizeNotificationHref("//evil.example")).toBeNull();
    expect(normalizeNotificationHref("https://user:secret@example.com/a")).toBeNull();
    expect(normalizeNotificationHref("/a/..//evil.example/x")).toBeNull();
    expect(normalizeNotificationHref("https://komunitas.example:8443/")).toBeNull();
    expect(normalizeNotificationHref(`/${"é".repeat(299)}`)).toBeNull();
  });
});

describe("Web Push anti-SSRF validation", () => {
  const validP256dh = Buffer.concat([Buffer.from([0x04]), Buffer.alloc(64, 7)]).toString(
    "base64url",
  );
  const validAuth = Buffer.alloc(16, 9).toString("base64url");

  it("menerima endpoint resmi browser dan kunci berukuran tepat", () => {
    const result = validatePushSubscriptionPayload({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
      keys: { p256dh: validP256dh, auth: validAuth },
    });
    expect(result).toEqual({
      endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
      p256dh: validP256dh,
      auth: validAuth,
    });
  });

  it("menolak endpoint SSRF, IP langsung, port kustom, dan kunci rusak", () => {
    expect(normalizePushEndpoint("https://127.0.0.1/push")).toBeNull();
    expect(normalizePushEndpoint("https://169.254.169.254/latest/meta-data")).toBeNull();
    expect(normalizePushEndpoint("https://evil.example/fcm/send/abc")).toBeNull();
    expect(normalizePushEndpoint("https://fcm.googleapis.com:8443/fcm/send/abc")).toBeNull();
    expect(normalizePushEndpoint("http://fcm.googleapis.com/fcm/send/abc")).toBeNull();

    // p256dh tidak diawali 0x04 atau panjang salah
    expect(
      validatePushSubscriptionPayload({
        endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
        keys: { p256dh: Buffer.alloc(65, 1).toString("base64url"), auth: validAuth },
      }),
    ).toBeNull();
    expect(
      validatePushSubscriptionPayload({
        endpoint: "https://fcm.googleapis.com/fcm/send/abc123",
        keys: { p256dh: validP256dh, auth: Buffer.alloc(8, 1).toString("base64url") },
      }),
    ).toBeNull();
  });
});

describe("getClientIp proxy trust rules", () => {
  it("mengembalikan null tanpa proxy tepercaya agar header klien tidak bisa dipalsukan", () => {
    delete process.env.VERCEL;
    delete process.env.CF_PAGES;
    delete process.env.TRUSTED_PROXY;
    const headers = new Headers({
      "x-forwarded-for": "203.0.113.10",
      "cf-connecting-ip": "203.0.113.11",
    });
    expect(getClientIp(headers)).toBeNull();
  });

  it("mengambil hop dari kanan pada x-forwarded-for saat TRUSTED_PROXY aktif", () => {
    process.env.TRUSTED_PROXY = "x-forwarded-for";
    process.env.TRUSTED_PROXY_HOPS = "1";
    const headers = new Headers({
      "x-forwarded-for": "198.51.100.1, ::ffff:203.0.113.42",
    });
    expect(getClientIp(headers)).toBe("203.0.113.42");

    process.env.TRUSTED_PROXY_HOPS = "2";
    expect(getClientIp(headers)).toBe("198.51.100.1");
  });

  it("membaca cf-connecting-ip dan x-vercel-forwarded-for sesuai platform", () => {
    process.env.TRUSTED_PROXY = "cloudflare";
    expect(getClientIp(new Headers({ "cf-connecting-ip": "203.0.113.77" }))).toBe(
      "203.0.113.77",
    );

    delete process.env.TRUSTED_PROXY;
    process.env.VERCEL = "1";
    expect(
      getClientIp(new Headers({ "x-vercel-forwarded-for": "198.51.100.9, 10.0.0.1" })),
    ).toBe("198.51.100.9");
  });
});
