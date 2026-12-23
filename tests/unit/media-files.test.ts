import { mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, expect, it, onTestFinished, vi } from "vitest";
import { STORAGE_BUCKETS } from "@/lib/constants";
import { downloadMediaFiles, mediaFilesIn } from "../../scripts/database/media-files.mjs";

const SERVICE = "https://proyek.supabase.co/storage/v1";
const BASE = `${SERVICE}/object/public`;
const file = (path: string) => ({ url: `${BASE}/${path}`, path });

describe("alamat berkas", () => {
  it("dibaca dari teks apa pun, tanpa mengulang berkas yang sama", () => {
    const html = `<img src="${BASE}/blog/a%20b.png?width=20"> ${BASE}/blog/a%20b.png`;
    // Baris cadangan berupa JSON, jadi tanda kutip di dalamnya didahului garis miring.
    expect(mediaFilesIn([JSON.stringify({ html }), `${BASE}/media/public/c.jpg`])).toEqual([
      { url: `${BASE}/blog/a%20b.png`, path: "blog/a b.png" },
      { url: `${BASE}/media/public/c.jpg`, path: "media/public/c.jpg" },
    ]);
  });

  it("yang keluar dari foldernya, bernama perangkat, atau salah tulis dilewati", () => {
    const names = ["media/../../rahasia.txt", "media/%2e%2e/%2e%2e/rahasia.txt", "media/a%5c..%5cb.jpg", "media/C:x.jpg", "media/%zz.jpg"];
    expect(mediaFilesIn(names.map((name) => `${BASE}/${name}`))).toEqual([]);
    expect(mediaFilesIn(["https://contoh.id/foto.jpg"])).toEqual([]);
  });
});

describe("unduhan berkas", () => {
  let folder: string;
  beforeEach(async () => {
    folder = await mkdtemp(join(tmpdir(), "openweb-berkas-"));
    onTestFinished(() => rm(folder, { recursive: true }));
  });

  it("menyimpan yang baru dan melewati yang sudah ada", async () => {
    const fetchFile = vi.fn<typeof fetch>(async (url) => new Response(`isi ${String(url).at(-5)}`));
    const files = [file("media/public/a.jpg"), file("members/b.jpg")];
    expect(await downloadMediaFiles(files, folder, { fetchFile })).toMatchObject({ downloaded: 2, kept: 0, bytes: 10 });
    expect(await readFile(join(folder, "media/public/a.jpg"), "utf8")).toBe("isi a");

    const more = [...files, file("music/tracks/c.mp3")];
    expect(await downloadMediaFiles(more, folder, { fetchFile })).toMatchObject({ downloaded: 1, kept: 2 });
    expect(fetchFile).toHaveBeenCalledTimes(3);
  });

  it("koneksi yang terputus dicoba lagi, dan sisa unduhan tidak dianggap selesai", async () => {
    let attempts = 0;
    const flaky = async () => {
      attempts += 1;
      if (attempts < 3) throw new TypeError("fetch failed");
      return new Response("utuh");
    };
    expect(await downloadMediaFiles([file("media/a.jpg")], folder, { fetchFile: flaky, retryDelayMs: 0 })).toMatchObject({
      downloaded: 1,
      failed: [],
    });

    const broken = async () => {
      throw new TypeError("fetch failed");
    };
    const report = await downloadMediaFiles([file("media/b.jpg")], folder, { fetchFile: broken, retryDelayMs: 0 });
    expect(report).toMatchObject({ downloaded: 0, failed: ["media/b.jpg"] });
    expect(await readdir(join(folder, "media"))).toEqual(["a.jpg"]);
  });

  it("unduhan yang putus di tengah dilanjutkan dari titik terakhirnya", async () => {
    const ranges: (string | undefined)[] = [];
    const server = createServer((request, response) => {
      ranges.push(request.headers.range);
      if (request.headers.range) {
        response.writeHead(206, { "content-length": 7 }).end("defghij");
        return;
      }
      response.writeHead(200, { "content-length": 10 });
      response.write("abc", () => setTimeout(() => response.destroy(), 50));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    onTestFinished(() => void server.close());

    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/a.jpg`;
    const report = await downloadMediaFiles([{ url, path: "media/a.jpg" }], folder, { retryDelayMs: 0 });
    expect(report).toMatchObject({ downloaded: 1, bytes: 10, failed: [] });
    expect(ranges).toEqual([undefined, "bytes=3-"]);
    expect(await readFile(join(folder, "media/a.jpg"), "utf8")).toBe("abcdefghij");
  });

  it("server yang sedang sibuk dicoba lagi, bukan dianggap tidak ada", async () => {
    // Storage membalas kesibukannya dengan status 400; status aslinya di dalam isi.
    const answers = [new Response("", { status: 429 }), Response.json({ statusCode: "503" }, { status: 400 }), new Response("utuh")];
    const fetchFile = async () => answers.shift()!;
    const report = await downloadMediaFiles([file("media/a.jpg")], folder, { fetchFile, retryDelayMs: 0 });
    expect(report).toMatchObject({ downloaded: 1, unavailable: [], failed: [] });
  });

  describe("yang belum disetujui", () => {
    const access = { service: SERVICE, headers: { apikey: "sb_secret_contoh" } };
    const refuse = (statusCode: string) => Response.json({ statusCode }, { status: 400 });
    /** Hanya kotak masuk privat yang berisi, dan hanya terbuka dengan kunci. */
    const inboxOnly = vi.fn<typeof fetch>(async (url, init) =>
      String(url).includes("/object/authenticated/") && new Headers(init?.headers).has("apikey")
        ? new Response("privat")
        : refuse("404"),
    );
    beforeEach(() => void inboxOnly.mockClear());

    it("diambil dari kotak masuknya dan disimpan di folder kotak masuk itu", async () => {
      const files = [file("media/public/a.jpg"), file("music/tracks/b.mp3")];
      const report = await downloadMediaFiles(files, folder, { access, fetchFile: inboxOnly });
      expect(report).toMatchObject({ downloaded: 2, unavailable: [], failed: [] });
      const { mediaInbox, musicInbox } = STORAGE_BUCKETS;
      expect(await readFile(join(folder, mediaInbox, "public/a.jpg"), "utf8")).toBe("privat");
      expect(await readFile(join(folder, musicInbox, "tracks/b.mp3"), "utf8")).toBe("privat");
      expect(await downloadMediaFiles(files, folder, { access, fetchFile: inboxOnly })).toMatchObject({
        downloaded: 0,
        kept: 2,
      });
    });

    it("kuncinya tidak pernah dikirim ke alamat publik atau ke proyek lain", async () => {
      const stranger = { url: "https://proyek-lain.supabase.co/storage/v1/object/public/media/c.jpg", path: "media/c.jpg" };
      const files = [file("media/a.jpg"), file("members/b.jpg"), stranger];
      const report = await downloadMediaFiles(files, folder, { access, fetchFile: inboxOnly });
      expect(report.downloaded).toBe(1);
      // Diunduh paralel, jadi urutannya tidak dijamin.
      expect(report.unavailable.toSorted()).toEqual(["media/c.jpg", "members/b.jpg"]);
      const keyed = inboxOnly.mock.calls.filter(([, init]) => new Headers(init?.headers).has("apikey"));
      expect(keyed.map(([url]) => url)).toEqual([`${SERVICE}/object/authenticated/media-inbox/a.jpg`]);
    });

    it("tanpa kunci dilaporkan terpisah dari yang gagal", async () => {
      const report = await downloadMediaFiles([file("media/a.jpg")], folder, { fetchFile: inboxOnly });
      expect(report).toMatchObject({ downloaded: 0, unavailable: ["media/a.jpg"], failed: [] });
    });

    it("kunci yang ditolak dihentikan dengan penjelasan, bukan dianggap berkas hilang", async () => {
      const refused = async (url: unknown) => refuse(String(url).includes("/public/") ? "404" : "403");
      await expect(
        downloadMediaFiles([file("media/a.jpg")], folder, { access, fetchFile: refused as typeof fetch }),
      ).rejects.toThrow(/Pengaturan → Unggahan.*SUPABASE_SECRET_KEY/);
    });
  });

  it("berkas kosong sisa kegagalan lama diunduh ulang", async () => {
    await downloadMediaFiles([file("media/a.jpg")], folder, { fetchFile: async () => new Response("lama") });
    await writeFile(join(folder, "media/a.jpg"), "");
    await downloadMediaFiles([file("media/a.jpg")], folder, { fetchFile: async () => new Response("baru") });
    expect(await readFile(join(folder, "media/a.jpg"), "utf8")).toBe("baru");
  });
});
