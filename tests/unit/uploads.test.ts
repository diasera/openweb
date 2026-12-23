import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { resolveUploaderName } from "@/lib/media/metadata";
import { createUploadUrl } from "@/lib/storage";
import {
  STORAGE_BUSY,
  STORAGE_FULL,
  STORAGE_REJECTED,
  STORAGE_TOO_LARGE,
  UPLOAD_INTERRUPTED,
  uploadProblem,
} from "@/lib/uploads/answer";
import { uploadFile } from "@/lib/uploads/client";
import { validateUploadDescriptor } from "@/lib/uploads/policy";
import type { UploadTicketPayload } from "@/lib/uploads/ticket";
import { verifyUpload } from "@/lib/uploads/verify";
import { mapWithConcurrency } from "@/lib/utils/concurrency";
import { SAMPLE_BYTES, sampleFile, SECRET_KEY, storage, storageFetch } from "../mocks/storage";

const MB = 1024 * 1024;
const { mediaInbox, musicInbox } = STORAGE_BUCKETS;

/** Pilihan yang diberikan ke pustaka unggah bertahap, dan cara mengakhirinya. */
interface ResumableUpload {
  options: Record<string, unknown> & {
    onBeforeRequest: (request: { getUnderlyingObject: () => unknown }) => void;
    onUploadUrlAvailable: () => void;
    onShouldRetry: (error: Error) => boolean;
    onError: (error: Error) => void;
    onSuccess: () => void;
  };
  url: string | null;
}
const resumable: ResumableUpload[] = [];
vi.mock("tus-js-client", () => ({
  Upload: class implements ResumableUpload {
    url = null;
    constructor(
      readonly file: File,
      readonly options: ResumableUpload["options"],
    ) {
      resumable.push(this);
    }
    start() {}
  },
}));

/** XMLHttpRequest secukupnya; permintaannya diteruskan ke layanan Storage tiruan. */
class BrowserRequest extends EventTarget {
  status = 0;
  responseText = "";
  readonly upload = new EventTarget();
  private url = "";
  private aborted = false;
  open(_method: string, url: string) {
    this.url = url;
  }
  abort() {
    this.aborted = true;
    this.dispatchEvent(new Event("loadend"));
  }
  async send(body: FormData) {
    this.dispatchEvent(new Event("loadstart"));
    this.upload.dispatchEvent(Object.assign(new Event("progress"), { lengthComputable: true, loaded: 1, total: 2 }));
    const outcome = await storageFetch(this.url, { method: "PUT", body }).then(
      async (answer) => {
        this.status = answer.status;
        this.responseText = await answer.text();
        return "load";
      },
      () => "error",
    );
    if (this.aborted) return;
    this.dispatchEvent(new Event(outcome));
    this.dispatchEvent(new Event("loadend"));
  }
}

/** Pengawas sambungan yang diam; jeda lain dilewati, urutannya tetap. */
let stalled: () => void;
function skipDelays(work: () => void, delay: number): void {
  if (delay === 60_000) stalled = work;
  else queueMicrotask(work);
}

beforeEach(() => {
  storage.reset();
  resumable.length = 0;
  vi.stubGlobal("setTimeout", skipDelays);
  vi.stubGlobal("fetch", storageFetch);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proyek.supabase.co");
  vi.stubEnv("SUPABASE_SECRET_KEY", SECRET_KEY);
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  return () => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  };
});

describe("arti jawaban Storage atas unggahan", () => {
  const refusal = (statusCode: string, message: string) => JSON.stringify({ statusCode, message });

  it("yang layak diulang: sambungan putus, terkunci, atau layanan sibuk", () => {
    expect(uploadProblem(0, "")).toEqual({ message: UPLOAD_INTERRUPTED, retry: true });
    for (const [status, body] of [
      [408, "TUS request body idle timeout"],
      [409, "Upload-Offset conflict"],
      [423, "The resource is locked"],
      [429, "Too many connections"],
      [503, ""],
      [400, refusal("423", "The resource is locked")],
      [400, refusal("503", "acquiring lock timeout")],
    ] as const) {
      expect(uploadProblem(status, body)).toEqual({ message: STORAGE_BUSY, retry: true });
    }
  });

  it("penolakan dijelaskan alasannya, tanpa menyalahkan koneksi", () => {
    for (const [status, body, message] of [
      [413, "Maximum size exceeded", STORAGE_TOO_LARGE],
      [400, refusal("413", "The object exceeded the maximum allowed size"), STORAGE_TOO_LARGE],
      [400, '{"message":"The object exceeded the maximum allowed size"}', STORAGE_TOO_LARGE],
      [402, "Service for this project is restricted", STORAGE_FULL],
      [400, refusal("400", "Invalid signature"), STORAGE_REJECTED],
      [415, "mime type is not supported", STORAGE_REJECTED],
    ] as const) {
      expect(uploadProblem(status, body)).toEqual({ message, retry: false });
    }
  });

  it("path yang sudah terisi berarti kiriman sebelumnya sampai", () => {
    expect(uploadProblem(409, "The resource already exists")).toBeNull();
    expect(uploadProblem(400, refusal("409", "The resource already exists"))).toBeNull();
  });
});

describe("mencocokkan berkas dengan tiketnya", () => {
  const ticket = (over: Partial<UploadTicketPayload> = {}): UploadTicketPayload => ({
    kind: "media",
    bucket: mediaInbox,
    path: "public/a.webp",
    mime: "image/webp",
    size: SAMPLE_BYTES,
    source: "public",
    ...over,
  });
  const verify = (payload: UploadTicketPayload) => {
    const policy = validateUploadDescriptor({ ...payload, name: payload.path, type: payload.mime });
    if (!policy.ok) throw new Error(policy.error);
    return verifyUpload(payload, policy.format);
  };
  beforeEach(() => storage.put(mediaInbox, "public/a.webp"));

  it("yang cocok diterima, dengan dua permintaan sekaligus", async () => {
    expect(await verify(ticket())).toEqual({ ok: true, mimeType: "image/webp" });
    expect(storage.requests()).toHaveLength(2);
    storage.put(musicInbox, "tracks/a.mp3");
    expect(
      await verify(ticket({ kind: "pin-music", bucket: musicInbox, path: "tracks/a.mp3", mime: "audio/mpeg" })),
    ).toEqual({ ok: true, mimeType: "audio/mpeg" });
  });

  it("ukuran, jenis, atau isi yang berubah ditolak", async () => {
    expect(await verify(ticket({ size: SAMPLE_BYTES + 1 }))).toEqual({ ok: false, reason: "invalid" });
    storage.replace(mediaInbox, "public/a.webp", { type: "image/png" });
    expect(await verify(ticket())).toEqual({ ok: false, reason: "invalid" });
    storage.replace(mediaInbox, "public/a.webp", { type: "image/webp", bytes: new Uint8Array(SAMPLE_BYTES) });
    expect(await verify(ticket())).toEqual({ ok: false, reason: "invalid" });
  });

  it("yang tidak pernah sampai ditolak, supaya formulir mengunggah ulang", async () => {
    expect(await verify(ticket({ path: "public/hilang.webp" }))).toEqual({ ok: false, reason: "invalid" });
  });

  it("layanan yang bermasalah tidak dianggap berkas yang salah", async () => {
    storage.outage(() => true);
    expect(await verify(ticket())).toEqual({ ok: false, reason: "unavailable" });
  });
});

describe("mengunggah dari peramban", () => {
  let permits: number;
  beforeEach(() => {
    permits = 0;
    vi.stubGlobal("XMLHttpRequest", BrowserRequest);
    vi.stubGlobal("fetch", async (input: string, init: RequestInit) => {
      if (input !== "/api/uploads/sign") return storageFetch(input, init);
      permits += 1;
      const { name } = JSON.parse(init.body as string);
      const path = `public/${permits}${name.slice(name.lastIndexOf("."))}`;
      const permit = await createUploadUrl(mediaInbox, path);
      return Response.json({
        bucket: mediaInbox,
        path,
        signedUrl: permit!.signedUrl,
        uploadToken: permit!.token,
        ticket: `tiket-${permits}`,
      });
    });
  });
  /** Percobaan pertama ditambah lima ulangannya. */
  const OFFLINE = Array<"offline">(6).fill("offline");
  /** Berkas yang dianggap lebih besar dari satu potongan, tanpa benar-benar memakan memori. */
  const bigVideo = () =>
    Object.defineProperty(new File([sampleFile("a.mp4")], "a.mp4", { type: "video/mp4" }), "size", { value: 20 * MB });

  it("tidak pernah mengirim kunci apa pun", async () => {
    const progress: number[] = [];
    const signed = await uploadFile("media", sampleFile("a.webp"), ({ percentage }) => progress.push(percentage));
    expect(signed.ticket).toBe("tiket-1");
    expect(storage.files()).toEqual([`${mediaInbox}/public/1.webp`]);
    expect(progress).toEqual([0, 50, 100]);
    const { headers } = storage.requests().at(-1)!;
    expect([headers.get("apikey"), headers.get("authorization")]).toEqual([null, null]);
  });

  it("jawaban yang hilang di jalan dicoba lagi tanpa membuat berkas kedua", async () => {
    const sent = uploadFile("media", sampleFile("a.webp"));
    await vi.waitFor(() => expect(permits).toBe(1));
    storage.disturb("lost");
    await sent;
    expect(storage.files()).toHaveLength(1);
    expect(permits).toBe(1);
  });

  it("sambungan yang diam dianggap putus, bukan ditunggu selamanya", async () => {
    storage.disturb("fine", "silent");
    const sent = uploadFile("media", sampleFile("a.webp"));
    await vi.waitFor(() => expect(storage.files()).toHaveLength(1));
    stalled();
    expect((await sent).ticket).toBe("tiket-1");
    expect(storage.files()).toHaveLength(1);

    void uploadFile("media", bigVideo());
    await vi.waitFor(() => expect(resumable).toHaveLength(1));
    const request = new BrowserRequest();
    const events: string[] = [];
    for (const name of ["loadend", "error"]) request.addEventListener(name, () => events.push(name));
    resumable[0].options.onBeforeRequest({ getUnderlyingObject: () => request });
    request.dispatchEvent(new Event("loadstart"));
    stalled();
    expect(events).toEqual(["loadend", "error"]);
  });

  it("terputus sampai semua percobaan habis: percobaan berikutnya memakai izin yang sama", async () => {
    const photo = sampleFile("a.webp");
    storage.disturb("fine", ...OFFLINE);
    await expect(uploadFile("media", photo)).rejects.toThrow(UPLOAD_INTERRUPTED);
    expect(storage.files()).toEqual([]);
    expect((await uploadFile("media", photo)).ticket).toBe("tiket-1");
    expect(permits).toBe(1);
  });

  it("panggilan kedua menunggu pengiriman yang masih berjalan, bukan berebut tempat", async () => {
    const photo = sampleFile("a.webp");
    const progress: string[] = [];
    const [first, second] = [
      uploadFile("media", photo, () => progress.push("pertama")),
      uploadFile("media", photo, () => progress.push("kedua")),
    ];
    expect(await second).toBe(await first);
    expect(permits).toBe(1);
    expect(storage.requests().filter(({ method }) => method === "PUT")).toHaveLength(1);
    // Kemajuannya mengikuti layar yang terakhir memintanya.
    expect(new Set(progress)).toEqual(new Set(["kedua"]));
    expect((await uploadFile("media", photo)).ticket).toBe("tiket-2");
  });

  it("izin yang ditolak atau sudah tua tidak dipakai lagi", async () => {
    const photo = sampleFile("a.webp");
    storage.disturb("fine", 413);
    await expect(uploadFile("media", photo)).rejects.toThrow(STORAGE_TOO_LARGE);
    storage.disturb("fine", ...OFFLINE);
    await expect(uploadFile("media", photo)).rejects.toThrow(UPLOAD_INTERRUPTED);
    expect(permits).toBe(2);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * 60 * 60 * 1000);
    expect((await uploadFile("media", photo)).ticket).toBe("tiket-3");
  });

  it("berkas besar dilanjutkan dari potongan terakhir, bukan dari nol", async () => {
    const video = bigVideo();
    const first = uploadFile("media", video);
    await vi.waitFor(() => expect(resumable).toHaveLength(1));
    const [upload] = resumable;
    expect(upload.options).toMatchObject({
      endpoint: "https://proyek.storage.supabase.co/storage/v1/upload/resumable/sign",
      uploadUrl: null,
      chunkSize: 6 * MB,
    });
    expect(Object.keys(upload.options.headers as object)).toEqual(["x-signature"]);
    upload.url = "https://proyek.storage.supabase.co/storage/v1/upload/resumable/sign/abc";
    upload.options.onUploadUrlAvailable();
    upload.options.onError(new Error("putus"));
    await expect(first).rejects.toThrow(UPLOAD_INTERRUPTED);

    const second = uploadFile("media", video);
    await vi.waitFor(() => expect(resumable).toHaveLength(2));
    expect(resumable[1].options.uploadUrl).toBe(upload.url);
    resumable[1].options.onSuccess();
    expect((await second).ticket).toBe("tiket-1");
    expect(permits).toBe(1);
  });

  it("perangkat yang sempat offline tetap mencoba lagi", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    void uploadFile("media", bigVideo());
    await vi.waitFor(() => expect(resumable).toHaveLength(1));
    const answer = (status: number, body: string) =>
      Object.assign(new Error("tus"), { originalResponse: { getStatus: () => status, getBody: () => body } });
    const { onShouldRetry } = resumable[0].options;
    expect(onShouldRetry(new Error("putus"))).toBe(true);
    expect(onShouldRetry(answer(429, ""))).toBe(true);
    expect(onShouldRetry(answer(201, ""))).toBe(true);
    expect(onShouldRetry(answer(413, ""))).toBe(false);
  });
});

describe("beberapa berkas sekaligus", () => {
  it("setelah satu gagal, berkas yang belum dimulai tidak ikut dikirim", async () => {
    const started: number[] = [];
    const sent = mapWithConcurrency([1, 2, 3, 4, 5], 2, async (item) => {
      started.push(item);
      await Promise.resolve();
      if (item === 1) throw new Error("terputus");
      return item;
    });
    await expect(sent).rejects.toThrow("terputus");
    await vi.waitFor(() => expect(started).toHaveLength(2));
    await Promise.resolve();
    expect(started).toEqual([1, 2]);
    expect(await mapWithConcurrency([3, 1, 2], 2, async (item) => item * 2)).toEqual([6, 2, 4]);
  });
});

describe("Batas ukuran file mengikuti paket Supabase Free (50 MB)", () => {
  it("menolak video 60 MB sebelum unggahan dimulai", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "klip.mp4",
      type: "video/mp4",
      size: 60 * MB,
    });
    expect(result).toEqual({ ok: false, error: "File terlalu besar (maks 50 MB)." });
  });

  it("menerima video tepat 50 MB", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "klip.mp4",
      type: "video/mp4",
      size: 50 * MB,
    });
    expect(result.ok).toBe(true);
  });

  it("menolak foto 51 MB", () => {
    const result = validateUploadDescriptor({
      kind: "media",
      name: "foto.jpg",
      type: "image/jpeg",
      size: 51 * MB,
    });
    expect(result).toEqual({ ok: false, error: "File terlalu besar (maks 50 MB)." });
  });

  it("menolak lagu 51 MB", () => {
    const result = validateUploadDescriptor({
      kind: "music",
      name: "lagu.mp3",
      type: "audio/mpeg",
      size: 51 * MB,
    });
    expect(result).toEqual({ ok: false, error: "Audio terlalu besar (maks 50 MB)." });
  });
});

describe('Isian "Unggah sebagai" saat membuat Pin', () => {
  it("dipakai juga saat admin yang mengunggah", () => {
    expect(resolveUploaderName("  Nadia  ", "Admin Kelas")).toBe("Nadia");
  });

  it("memakai nama admin bila isiannya kosong", () => {
    expect(resolveUploaderName("", "Admin Kelas")).toBe("Admin Kelas");
  });

  it("kosong untuk kiriman pengunjung tanpa nama", () => {
    expect(resolveUploaderName(null, null)).toBeNull();
  });
});
