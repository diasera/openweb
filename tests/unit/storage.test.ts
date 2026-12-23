import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import {
  createUploadUrl,
  fileInfo,
  listFiles,
  moveFile,
  opensStorage,
  readFileStart,
  removeFiles,
  storeFile,
  temporaryUrls,
  UPLOADS_NOT_READY,
} from "@/lib/storage";
import {
  isPublicFile,
  publicFilePath,
  publicFileUrl,
  resumableUploadUrl,
  storageOrigins,
} from "@/lib/storage/address.mts";
import { SAMPLE_BYTES, sampleFile, SECRET_KEY, storage, storageFetch } from "../mocks/storage";

const panel = vi.hoisted(() => ({ readSecrets: vi.fn(), saveSecret: vi.fn() }));
vi.mock("@/lib/store/secrets", () => panel);

const PROJECT = "https://proyek.supabase.co";
const { media, mediaInbox, music, site } = STORAGE_BUCKETS;

beforeEach(() => {
  storage.reset();
  // Jeda sebelum mengulang dilewati, urutannya tetap.
  vi.stubGlobal("setTimeout", (work: () => void) => queueMicrotask(work));
  vi.stubGlobal("fetch", storageFetch);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", PROJECT);
  vi.stubEnv("SUPABASE_SECRET_KEY", SECRET_KEY);
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  return () => {
    warn.mockRestore();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  };
});

describe("alamat berkas publik", () => {
  it("ditulis persis seperti yang sudah tersimpan di database", () => {
    expect(publicFileUrl(media, "public/a.jpg")).toBe(`${PROJECT}/storage/v1/object/public/media/public/a.jpg`);
    expect(publicFileUrl(site, "logo lama (1)+é.png")).toBe(
      `${PROJECT}/storage/v1/object/public/site/logo%20lama%20(1)+%C3%A9.png`,
    );
  });

  it("dan path-nya bisa dibaca kembali", () => {
    for (const path of ["public/a.jpg", "logo lama (1)+é.png", "a&b=c,d;e@f$g.png"]) {
      expect(publicFilePath(media, publicFileUrl(media, path))).toBe(path);
    }
  });

  it("alamat di luar bucket situs ini tidak pernah menjadi path", () => {
    const base = `${PROJECT}/storage/v1/object/public`;
    const strangers = [
      `${base}/site/a.jpg`,
      `${base}/media/`,
      `${base}/media//a.jpg`,
      `${base}/media/%2e%2e/site/a.jpg`,
      `${base}/media/a%2F..%2Fb.jpg`,
      `${base}/media/a%5Cb.jpg`,
      `${base}/media/a%00.jpg`,
      `${base}/media/%zz.jpg`,
      "https://proyek-lain.supabase.co/storage/v1/object/public/media/a.jpg",
      "https://orang@proyek.supabase.co/storage/v1/object/public/media/a.jpg",
      "http://proyek.supabase.co/storage/v1/object/public/media/a.jpg",
      "bukan alamat",
      "",
    ];
    expect(strangers.map((url) => publicFilePath(media, url))).toEqual(strangers.map(() => null));
  });

  it("pengoptimal gambar hanya menerima berkas publik situs ini tanpa query", () => {
    expect(isPublicFile(publicFileUrl(media, "a.jpg"))).toBe(true);
    for (const url of [
      `${publicFileUrl(media, "a.jpg")}?width=20`,
      `${PROJECT}/storage/v1/object/sign/media-inbox/a.jpg?token=x`,
      `${PROJECT}/storage/v1/object/authenticated/media-inbox/a.jpg`,
      "https://proyek-lain.supabase.co/storage/v1/object/public/media/a.jpg",
      "blob:https://situs.id/1",
      "/foto.jpg",
    ]) {
      expect(isPublicFile(url)).toBe(false);
    }
  });

  it("tanpa alamat proyek tidak ada berkas yang dianggap milik situs", () => {
    for (const value of ["", "https://YOUR-PROJECT-REF.supabase.co", "bukan alamat"]) {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", value);
      expect(isPublicFile(`${PROJECT}/storage/v1/object/public/media/a.jpg`)).toBe(false);
      expect(storageOrigins()).toEqual([]);
      expect(() => publicFileUrl(media, "a.jpg")).toThrow("NEXT_PUBLIC_SUPABASE_URL");
    }
  });
});

describe("titik unggah berkas besar", () => {
  const permit = (project: string) => `${project}/storage/v1/object/upload/sign/media-inbox/public/a.mp4?token=t`;

  it("langsung ke host Storage, yang juga diizinkan kebijakan keamanan halaman", () => {
    expect(resumableUploadUrl(permit(PROJECT))).toBe(
      "https://proyek.storage.supabase.co/storage/v1/upload/resumable/sign",
    );
    expect(storageOrigins()).toEqual([PROJECT, "https://proyek.storage.supabase.co"]);
  });

  it("host lain, misalnya Supabase yang dipasang sendiri, dipakai apa adanya", () => {
    for (const project of ["http://127.0.0.1:54321", "https://berkas.situs.id", "https://proyek.storage.supabase.co"]) {
      vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", project);
      expect(resumableUploadUrl(permit(project))).toBe(`${project}/storage/v1/upload/resumable/sign`);
      expect(storageOrigins()).toEqual([project]);
    }
  });
});

describe("kunci server", () => {
  it("hanya dikirim di header apikey", async () => {
    await fileInfo(media, "a.jpg");
    const { headers } = storage.requests().at(-1)!;
    expect([headers.get("apikey"), headers.get("authorization")]).toEqual([SECRET_KEY, null]);
  });

  const refusal = () =>
    fileInfo(media, "a.jpg").then(
      () => "diterima",
      (error: Error) => error.message,
    );

  it.each([
    ["kunci publik", "sb_publishable_jangan-bocor"],
    ["kunci service_role versi lama", "eyJhbGciOi.jangan-bocor.lama"],
    ["kunci dengan karakter asing", "sb_secret_jangan-bocor\r\nx: y"],
  ])("%s ditolak tanpa menyebut isinya", async (_kind, key) => {
    vi.stubEnv("SUPABASE_SECRET_KEY", key);
    const message = await refusal();
    expect(message).toContain("sb_secret_");
    expect(message).not.toContain("jangan-bocor");
    expect(storage.requests()).toEqual([]);
  });

  it.each(["", "your-secret-key"])("yang belum dipasang (%j) dijelaskan ke pemilik situs", async (key) => {
    vi.stubEnv("SUPABASE_SECRET_KEY", key);
    panel.readSecrets.mockResolvedValue({ session: "acak" });
    expect(await refusal()).toBe(UPLOADS_NOT_READY);
    expect(storage.requests()).toEqual([]);
  });

  it("kunci baru dicoba dulu ke penyimpanannya", async () => {
    expect(await opensStorage(SECRET_KEY)).toBe(true);
    expect(await opensStorage("sb_secret_proyek-lain")).toBe(false);
    storage.disturb("offline", "offline", "offline");
    await expect(opensStorage(SECRET_KEY)).rejects.toThrow();
  });
});

describe("memeriksa berkas", () => {
  beforeEach(() => storage.put(mediaInbox, "a.webp"));

  it("ukuran, jenis, dan isi awalnya", async () => {
    expect(await fileInfo(mediaInbox, "a.webp")).toEqual({ size: SAMPLE_BYTES, mimeType: "image/webp" });
    const start = await readFileStart(mediaInbox, "a.webp", 4);
    expect(new TextDecoder().decode(start!)).toBe("RIFF");
    expect(storage.requests().at(-1)!.headers.get("range")).toBe("bytes=0-3");
  });

  it("isi awalnya tetap sependek yang diminta walau server mengirim semuanya", async () => {
    vi.stubGlobal("fetch", async () => new Response(new Uint8Array(500).fill(7)));
    expect(await readFileStart(mediaInbox, "a.webp", 16)).toEqual(new Uint8Array(16).fill(7));
  });

  it("yang tidak ada dibedakan dari yang belum bisa dipastikan", async () => {
    expect(await fileInfo(mediaInbox, "hilang.webp")).toBeNull();
    expect(await readFileStart(mediaInbox, "hilang.webp", 4)).toBeNull();
    await expect(fileInfo("bucket-hilang", "a.webp")).rejects.toThrow("Bucket not found");
    storage.outage(() => true);
    await expect(fileInfo(mediaInbox, "a.webp")).rejects.toThrow("sengaja ditolak");
  });
});

describe("gangguan sesaat", () => {
  beforeEach(() => storage.put(media, "a.jpg"));

  it.each([
    ["sambungan putus", "offline" as const],
    ["terlalu ramai", 429],
    ["database Storage lambat", 544],
    ["berkas terkunci", 423],
    ["layanan bermasalah", 503],
  ])("%s: diulang sampai berhasil", async (_name, trouble) => {
    storage.disturb(trouble, trouble);
    expect(await fileInfo(media, "a.jpg")).not.toBeNull();
  });

  it("berhenti setelah tiga kali, dan penolakan tidak diulang", async () => {
    storage.disturb(503, 503, 503, 503);
    await expect(fileInfo(media, "a.jpg")).rejects.toThrow("sengaja diganggu");
    expect(storage.requests()).toHaveLength(3);
    storage.reset();
    await fileInfo(media, "hilang.jpg");
    expect(storage.requests()).toHaveLength(1);
  });

  it("layanan yang tidak menjawab dibatasi waktunya dan tidak ditunggu berkali-kali", async () => {
    const limit = vi.spyOn(AbortSignal, "timeout").mockImplementation(() =>
      AbortSignal.abort(new DOMException("terlalu lama", "TimeoutError")),
    );
    await expect(fileInfo(media, "a.jpg")).rejects.toThrow("terlalu lama");
    expect(limit).toHaveBeenCalledTimes(1);
    limit.mockRestore();
  });
});

describe("memindahkan berkas", () => {
  beforeEach(() => storage.put(mediaInbox, "a.jpg"));

  it("ke bucket lain dengan path yang sama, dan aman diulang", async () => {
    expect(await moveFile(mediaInbox, media, "a.jpg")).toBe(true);
    expect(await moveFile(mediaInbox, media, "a.jpg")).toBe(true);
    expect(storage.files()).toEqual([`${media}/a.jpg`]);
  });

  it("jawaban yang hilang setelah berkasnya pindah tetap dianggap berhasil", async () => {
    storage.disturb("lost");
    expect(await moveFile(mediaInbox, media, "a.jpg")).toBe(true);
    expect(storage.files()).toEqual([`${media}/a.jpg`]);
  });

  it("yang gagal dilaporkan gagal, dan berkasnya tidak berubah", async () => {
    expect(await moveFile(mediaInbox, media, "hilang.jpg")).toBe(false);
    storage.outage((bucket) => bucket === media);
    expect(await moveFile(mediaInbox, media, "a.jpg")).toBe(false);
    expect(storage.files()).toEqual([`${mediaInbox}/a.jpg`]);
  });
});

describe("mengunggah, menghapus, dan membaca daftar", () => {
  it("izin unggah hanya untuk path baru", async () => {
    const permit = await createUploadUrl(mediaInbox, "public/a.jpg");
    expect(permit).toMatchObject({ signedUrl: expect.stringContaining("/object/upload/sign/media-inbox/public/a.jpg?token=") });
    expect(permit!.signedUrl).toContain(permit!.token);
    storage.put(mediaInbox, "public/a.jpg");
    expect(await createUploadUrl(mediaInbox, "public/a.jpg")).toBeNull();
  });

  it("berkas kecil dari server tersimpan dengan jenis yang sudah diperiksa", async () => {
    const photo = new File([sampleFile("a.jpg")], "a.jpg", { type: "image/pjpeg" });
    expect(await storeFile(site, "logo.jpg", photo, "image/jpeg")).toBe(true);
    expect(await fileInfo(site, "logo.jpg")).toEqual({ size: SAMPLE_BYTES, mimeType: "image/jpeg" });
  });

  it("unggahan dari server yang jawabannya hilang tidak dianggap gagal", async () => {
    storage.disturb("lost");
    expect(await storeFile(site, "logo.jpg", sampleFile("a.jpg"), "image/jpeg")).toBe(true);
    storage.outage(() => true);
    expect(await storeFile(site, "lain.jpg", sampleFile("a.jpg"), "image/jpeg")).toBe(false);
  });

  it("menghapus yang sudah tidak ada bukan kegagalan", async () => {
    storage.put(music, "a.mp3", "b.mp3");
    expect(await removeFiles(music, ["a.mp3", "hilang.mp3"])).toBe(true);
    expect(storage.files()).toEqual([`${music}/b.mp3`]);
    storage.outage(() => true);
    expect(await removeFiles(music, ["b.mp3"])).toBe(false);
  });

  it("daftar kosong tidak pernah dikirim", async () => {
    expect(await removeFiles(music, [])).toBe(true);
    expect(await temporaryUrls(mediaInbox, [])).toEqual(new Map());
    expect(storage.requests()).toEqual([]);
  });

  it("isi folder dari yang paling lama, dan gangguan tidak dianggap folder kosong", async () => {
    storage.put(mediaInbox, "public/b.jpg", "public/a.jpg", "public/dalam/c.jpg", "admin/d.jpg");
    const names = async (offset: number) =>
      (await listFiles(mediaInbox, "public", { limit: 1, offset })).map((found) => found.name);
    expect(await names(0)).toEqual(["b.jpg"]);
    expect(await names(1)).toEqual(["a.jpg"]);
    storage.outage(() => true);
    await expect(names(0)).rejects.toThrow("sengaja ditolak");
  });

  it("alamat sementara membuka berkas privat; yang tidak ada dilewati", async () => {
    storage.put(mediaInbox, "a.jpg");
    const urls = await temporaryUrls(mediaInbox, ["a.jpg", "hilang.jpg"]);
    expect([...urls.keys()]).toEqual(["a.jpg"]);
    expect((await fetch(urls.get("a.jpg")!)).status).toBe(200);
    storage.outage(() => true);
    expect(await temporaryUrls(mediaInbox, ["a.jpg"])).toEqual(new Map());
  });
});
