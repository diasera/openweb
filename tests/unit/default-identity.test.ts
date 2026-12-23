import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DEMO_MEDIA,
  DEMO_MEDIA_SLIDES,
  DEMO_MEMBERS,
  DEMO_POSTS,
  DEMO_SETTINGS,
} from "@/lib/data/demo/content";
import { siteIcon, siteTouchIcon } from "@/lib/site-config/icons";
import { hexToRgbChannels, themeCss } from "@/lib/theme";
import { DEFAULT_THEME_HEX } from "@/lib/theme/presets";
import { rgbContrastRatio } from "@/lib/utils/color";

const UPLOADED = "https://berkas.contoh.id/ikon.png";

describe("ikon situs tanpa unggahan", () => {
  it("lambang bawaan hanya untuk situs yang belum diberi nama", () => {
    expect(siteIcon({ favicon_url: null, site_name: "Ruang Bersama" })).toBe("/icon.svg");
    expect(siteIcon({ favicon_url: null, site_name: "Kelas 12 IPA" })).toBe("/api/pwa/192");
    expect(siteIcon({ favicon_url: UPLOADED, site_name: "Ruang Bersama" })).toBe(UPLOADED);
  });

  it("ikon layar utama selalu gambar biasa, karena ponsel tertentu menolak SVG", () => {
    expect(siteTouchIcon({ favicon_url: null })).toBe("/api/pwa/192");
    expect(siteTouchIcon({ favicon_url: UPLOADED })).toBe(UPLOADED);
  });
});

describe("warna bawaan", () => {
  const primary = hexToRgbChannels(DEFAULT_THEME_HEX.primary)!;

  it("teks putih di atasnya memenuhi WCAG AA", () => {
    const channels = primary.split(" ").map(Number) as [number, number, number];
    expect(rgbContrastRatio(channels, [255, 255, 255])).toBeGreaterThanOrEqual(4.5);
  });

  const globals = readFileSync("src/app/globals.css", "utf8");
  /** Nilai sebuah token di tema terang, lalu di tema gelap. */
  const written = (name: string) =>
    [...globals.matchAll(new RegExp(`^\\s*${name}: (.+);$`, "gm"))].map((match) => match[1]);

  it("turunannya di globals.css sama dengan hitungan mesin tema", () => {
    const [, light, dark] = /^:root\{(.*)\}\.dark\{(.*)\}$/.exec(
      themeCss({ primary, accent: primary })!,
    )!;
    const tokens = (block: string) => [...block.matchAll(/(--[\w-]+):([^;]+);/g)];
    for (const [, name, value] of tokens(light!)) {
      expect([name, written(name!)[0]]).toEqual([name, value]);
    }
    for (const [, name, value] of tokens(dark!)) {
      if (!/readable|on-photo/.test(name!)) continue;
      expect([name, written(name!)[1]]).toEqual([name, value]);
    }
  });

  it("tombolnya bertulisan putih di kedua tema", () => {
    expect(written("--primary")).toEqual([primary, primary]);
    expect(written("--primary-foreground")).toEqual(["255 255 255", "255 255 255"]);
  });
});

describe("isi contoh", () => {
  const { hero_image_url, hero_image_width, hero_image_height } = DEMO_SETTINGS;
  const hero = { id: "hero", url: hero_image_url!, width: hero_image_width, height: hero_image_height };
  const pictures = [hero, ...DEMO_MEDIA, ...DEMO_MEDIA_SLIDES];

  it("setiap gambar dan video ada berkasnya, dengan ukuran yang tertulis", () => {
    for (const { id, url, width, height } of pictures) {
      expect([id, url]).toEqual([id, expect.stringMatching(/^\/demo\/[\w-]+\.(?:svg|mp4)$/)]);
      expect([id, existsSync(`public${url}`)]).toEqual([id, true]);
      if (!url.endsWith(".svg")) continue;
      const size = /^<svg [^>]*width="(\d+)" height="(\d+)"/.exec(readFileSync(`public${url}`, "utf8"));
      expect([id, Number(size?.[1]), Number(size?.[2])]).toEqual([id, width, height]);
    }
  });

  it("peta situs dan feed menuliskannya dengan alamat lengkap", async () => {
    const [{ default: sitemap }, { getSiteFeed }] = await Promise.all([
      import("@/app/sitemap"),
      import("@/lib/seo/feed"),
    ]);
    const addresses = [
      ...(await sitemap()).flatMap((page) => page.images ?? []),
      ...(await getSiteFeed()).entries.map((entry) => entry.coverImageUrl),
    ];
    expect(addresses.length).toBeGreaterThan(DEMO_MEMBERS.length + DEMO_POSTS.length);
    for (const address of addresses) expect(address).toMatch(/^https?:\/\/[^/]+\/demo\//);
  });

  it("setiap anggota punya potret dan setiap artikel punya sampul", () => {
    const files = [...DEMO_MEMBERS.map((row) => row.photo_url), ...DEMO_POSTS.map((row) => row.cover_image_url)];
    for (const file of files) expect([file, existsSync(`public${file}`)]).toEqual([file, true]);
    expect(new Set(DEMO_MEMBERS.map((row) => row.photo_url)).size).toBe(DEMO_MEMBERS.length);
  });
});
