import { beforeEach, describe, expect, it, vi } from "vitest";
import { resolveUploaderName } from "@/lib/media/metadata";
import { uploadFile } from "@/lib/uploads/client";
import { validateUploadDescriptor } from "@/lib/uploads/policy";
import {
  signedResumableUploadEndpoint,
  STORAGE_BUSY,
  STORAGE_FULL,
  STORAGE_REJECTED,
  STORAGE_TOO_LARGE,
  UPLOAD_INTERRUPTED,
  uploadProblem,
} from "@/lib/uploads/storage";
import { mapWithConcurrency } from "@/lib/utils/concurrency";

const MB = 1024 * 1024;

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

/**
 * Nasib tiap pengiriman, berurutan; sesudahnya selalu sampai. "lost" =
 * berkasnya sampai tetapi jawabannya hilang, "silent" = tidak pernah dijawab.
 */
type Fate = "offline" | "lost" | "silent" | number;
let fates: Fate[];
let stored: string[];
let requests: Array<{ url: string; headers: Record<string, string> }>;

/** XMLHttpRequest secukupnya, dengan layanan Storage tiruan di baliknya. */
class BrowserRequest extends EventTarget {
  status = 0;
  responseText = "";
  readonly upload = new EventTarget();
  private url = "";
  private readonly headers: Record<string, string> = {};
  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader(name: string, value: string) {
    this.headers[name] = value;
  }
  abort() {
    this.dispatchEvent(new Event("loadend"));
  }
  async send() {
    requests.push({ url: this.url, headers: this.headers });
    this.dispatchEvent(new Event("loadstart"));
    this.upload.dispatchEvent(
      Object.assign(new Event("progress"), { lengthComputable: true, loaded: 1, total: 2 }),
    );
    await Promise.resolve();
    const fate = fates.shift();
    if (typeof fate === "number") this.status = fate;
    else if (fate !== "offline") {
      this.status = stored.includes(this.url) ? 400 : 200;
      this.responseText =
        this.status === 200 ? "" : '{"statusCode":"409","message":"The resource already exists"}';
      if (this.status === 200) stored.push(this.url);
    }
    if (fate === "silent") return;
    this.dispatchEvent(new Event(fate === "offline" || fate === "lost" ? "error" : "load"));
    this.dispatchEvent(new Event("loadend"));
  }
}

/** Pengawas sambungan yang diam; jeda lain dilewati, urutannya tetap. */
let stalled: () => void;
function skipDelays(work: () => void, delay: number): void {
  if (delay === 60_000) stalled = work;
  else queueMicrotask(work);
}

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

describe("Unggahan besar (TUS) ke Supabase Storage", () => {
  it("memakai endpoint resumable bertanda tangan di host storage langsung", () => {
    expect(signedResumableUploadEndpoint("https://abcd1234.supabase.co")).toBe(
      "https://abcd1234.storage.supabase.co/storage/v1/upload/resumable/sign",
    );
  });

  it("tetap memakai host yang sama untuk Supabase self-hosted", () => {
    expect(signedResumableUploadEndpoint("http://127.0.0.1:54321/")).toBe(
      "http://127.0.0.1:54321/storage/v1/upload/resumable/sign",
    );
  });
});

describe("mengunggah dari peramban", () => {
  let permits: number;
  beforeEach(() => {
    permits = 0;
    fates = [];
    stored = [];
    requests = [];
    resumable.length = 0;
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://proyek.supabase.co");
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "kunci-publik");
    vi.stubGlobal("setTimeout", skipDelays);
    vi.stubGlobal("XMLHttpRequest", BrowserRequest);
    vi.stubGlobal("fetch", async () => {
      permits += 1;
      return Response.json({
        bucket: "media-inbox",
        path: `public/${permits}`,
        signedUrl: `https://proyek.supabase.co/tempat/${permits}`,
        uploadToken: `tanda-${permits}`,
        ticket: `tiket-${permits}`,
      });
    });
    return () => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
    };
  });
  /** Percobaan pertama ditambah lima ulangannya. */
  const OFFLINE = Array<Fate>(6).fill("offline");
  const photo = () => new File(["isi"], "a.webp", { type: "image/webp" });
  /** Berkas yang dianggap lebih besar dari satu potongan, tanpa benar-benar memakan memori. */
  const bigVideo = () =>
    Object.defineProperty(new File(["isi"], "a.mp4", { type: "video/mp4" }), "size", { value: 20 * MB });

  it("berkas kecil dikirim sekali jalan ke tempat yang diizinkan, dengan kemajuannya", async () => {
    const progress: number[] = [];
    const signed = await uploadFile("media", photo(), ({ percentage }) => progress.push(percentage));
    expect(signed.ticket).toBe("tiket-1");
    expect(progress).toEqual([0, 50, 100]);
    expect(requests).toEqual([
      {
        url: "https://proyek.supabase.co/tempat/1",
        headers: { apikey: "kunci-publik", authorization: "Bearer kunci-publik", "x-upsert": "false" },
      },
    ]);
  });

  it("jawaban yang hilang di jalan dicoba lagi tanpa membuat berkas kedua", async () => {
    fates = ["lost"];
    expect((await uploadFile("media", photo())).ticket).toBe("tiket-1");
    expect(requests).toHaveLength(2);
    expect(stored).toHaveLength(1);
    expect(permits).toBe(1);
  });

  it("sambungan yang diam dianggap putus, bukan ditunggu selamanya", async () => {
    fates = ["silent"];
    const sent = uploadFile("media", photo());
    await vi.waitFor(() => expect(stored).toHaveLength(1));
    stalled();
    expect((await sent).ticket).toBe("tiket-1");
    expect(stored).toHaveLength(1);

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
    const file = photo();
    fates = [...OFFLINE];
    await expect(uploadFile("media", file)).rejects.toThrow(UPLOAD_INTERRUPTED);
    expect(stored).toEqual([]);
    expect((await uploadFile("media", file)).ticket).toBe("tiket-1");
    expect(permits).toBe(1);
  });

  it("panggilan kedua menunggu pengiriman yang masih berjalan, bukan berebut tempat", async () => {
    const file = photo();
    const progress: string[] = [];
    const [first, second] = [
      uploadFile("media", file, () => progress.push("pertama")),
      uploadFile("media", file, () => progress.push("kedua")),
    ];
    expect(await second).toBe(await first);
    expect(permits).toBe(1);
    expect(requests).toHaveLength(1);
    // Kemajuannya mengikuti layar yang terakhir memintanya.
    expect(new Set(progress)).toEqual(new Set(["kedua"]));
    expect((await uploadFile("media", file)).ticket).toBe("tiket-2");
  });

  it("izin yang ditolak atau sudah tua tidak dipakai lagi", async () => {
    const file = photo();
    fates = [413];
    await expect(uploadFile("media", file)).rejects.toThrow(STORAGE_TOO_LARGE);
    fates = [...OFFLINE];
    await expect(uploadFile("media", file)).rejects.toThrow(UPLOAD_INTERRUPTED);
    expect(permits).toBe(2);
    vi.spyOn(Date, "now").mockReturnValue(Date.now() + 2 * 60 * 60 * 1000);
    expect((await uploadFile("media", file)).ticket).toBe("tiket-3");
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
      headers: { apikey: "kunci-publik", "x-signature": "tanda-1" },
    });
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
      Object.assign(new Error("tus"), {
        originalResponse: { getStatus: () => status, getBody: () => body },
      });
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
