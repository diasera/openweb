import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { sentMediaStatus } from "@/lib/media/finalize";
import { verifyStoredObject } from "@/lib/supabase/storage";
import { signUploadTicket } from "@/lib/uploads/ticket";

const PROJECT = "https://proyek.supabase.co";
const publicUrl = (path: string) =>
  `${PROJECT}/storage/v1/object/public/${STORAGE_BUCKETS.media}/${path}`;

let answer: (url: URL) => Response;
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "kunci-uji");
  vi.stubEnv("AUTH_SECRET", "rahasia-uji-".repeat(4));
  vi.stubGlobal("fetch", async (input: string | URL | Request) =>
    answer(new URL(input instanceof Request ? input.url : input)),
  );
  vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  };
});

describe("mencocokkan berkas dengan tiketnya", () => {
  const verify = () =>
    verifyStoredObject(STORAGE_BUCKETS.mediaInbox, "public/a.jpg", 10, "image/jpeg");

  it("yang tidak ada di tempatnya ditolak, supaya formulir mengunggah ulang", async () => {
    // Status aslinya ada di dalam isi; status HTTP-nya selalu 400.
    answer = () =>
      Response.json(
        { statusCode: "404", error: "not_found", message: "Object not found" },
        { status: 400 },
      );
    expect(await verify()).toEqual({ ok: false, reason: "invalid" });
  });

  it("layanan yang bermasalah tidak dianggap berkas yang hilang", async () => {
    answer = () => new Response("upstream timeout", { status: 504 });
    expect(await verify()).toEqual({ ok: false, reason: "unavailable" });
    answer = () => {
      throw new TypeError("fetch failed");
    };
    expect(await verify()).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("mengenali kiriman yang sudah tersimpan", () => {
  const PIN = "00000000-0000-4000-8000-000000000001";
  /** Satu Pin tersimpan: sampul a.jpg, lalu slide b.jpg. */
  const stored = (url: URL): Response => {
    if (url.pathname.endsWith("/media_slides")) return Response.json([{ url: publicUrl("public/b.jpg") }]);
    const cover = url.searchParams.get("url");
    if (cover) return Response.json(cover === `eq.${publicUrl("public/a.jpg")}` ? [{ id: PIN }] : []);
    return Response.json([{ status: "approved", source: "admin", url: publicUrl("public/a.jpg") }]);
  };
  const tickets = (...names: string[]) =>
    Promise.all(
      names.map((name) =>
        signUploadTicket({
          kind: "media",
          bucket: STORAGE_BUCKETS.mediaInbox,
          path: `public/${name}`,
          mime: "image/jpeg",
          size: 10,
          source: "public",
        }),
      ),
    );
  beforeEach(() => {
    answer = stored;
  });

  it("berkas dan urutannya sama persis: dijawab dengan status Pin-nya", async () => {
    expect(await sentMediaStatus(await tickets("a.jpg", "b.jpg"))).toBe("approved");
  });

  it("selain itu dianggap kiriman lain", async () => {
    for (const names of [["a.jpg"], ["c.jpg"], ["a.jpg", "c.jpg"], ["a.jpg", "b.jpg", "c.jpg"]]) {
      expect(await sentMediaStatus(await tickets(...names))).toBeNull();
    }
    expect(await sentMediaStatus([...(await tickets("a.jpg", "b.jpg")), "tiket-palsu"])).toBeNull();
  });
});
