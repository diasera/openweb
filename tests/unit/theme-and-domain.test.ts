import { describe, expect, it } from "vitest";
import {
  ensureMemberSlugs,
  memberProfilePath,
  nextAvailableMemberSlug,
  slugifyMemberName,
} from "@/lib/members/slug";
import {
  encodeSongfessContent,
  MAX_SONGFESS_TEXT_LENGTH,
  parseSongfessContent,
} from "@/lib/messages/songfess";
import { encodeQrMatrix, qrMatrixToSvgPath } from "@/lib/qr";
import {
  evaluateBrandContrast,
  hexToRgbChannels,
  rgbChannelsToHex,
  THEME_PRESET_IDS,
  themeCss,
} from "@/lib/theme";

describe("Theme OKLCH & dual contrast (WCAG 2.2 AA + APCA)", () => {
  const edgeColors = ["#E60023", "#FFEE00", "#00F0FF", "#0A1133", "#7C3AED"];

  it("menjamin kontras teks ≥ 4.5 WCAG dan APCA memadai di seluruh 5 preset", () => {
    for (const presetId of THEME_PRESET_IDS) {
      for (const hex of edgeColors) {
        const result = evaluateBrandContrast(hex, presetId);
        expect(result.lightRatio).toBeGreaterThanOrEqual(4.5);
        expect(result.darkRatio).toBeGreaterThanOrEqual(4.5);
        expect(result.lightApca).toBeGreaterThanOrEqual(55);
        expect(result.darkApca).toBeGreaterThanOrEqual(42);
      }
    }
  });

  it("menghasilkan CSS :root dan .dark valid dari token tema", () => {
    expect(themeCss(null)).toBeNull();
    const css = themeCss({ preset: "editorial-paper", primary: hexToRgbChannels("#2563EB")! });
    expect(css).toContain(":root{");
    expect(css).toContain(".dark{");
    expect(css).toContain("--primary-readable:");
    expect(css).toContain("--primary-oklch:oklch(");
    expect(rgbChannelsToHex("230 0 35")).toBe("#e60023");
  });
});

describe("Offline ISO QR encoder", () => {
  it("menghasilkan matriks persegi dengan finder pattern & path SVG quiet zone 4", () => {
    const matrix = encodeQrMatrix("https://ruangbersama.example/profil/nadia-putri");
    expect(matrix.version).toBeGreaterThanOrEqual(1);
    expect(matrix.size).toBe(matrix.version * 4 + 17);
    expect(matrix.modules.length).toBe(matrix.size);
    // Pojok kiri atas finder pattern 7x7 harus gelap di (0,0) dan pusat (3,3)
    expect(matrix.modules[0]?.[0]).toBe(true);
    expect(matrix.modules[3]?.[3]).toBe(true);
    expect(matrix.modules[1]?.[1]).toBe(false);

    const path = qrMatrixToSvgPath(matrix, 4);
    expect(path).toContain("M4,4h1v1h-1z");
  });

  it("melempar RangeError bila payload melebihi kapasitas versi 10", () => {
    expect(() => encodeQrMatrix("x".repeat(300))).toThrow(RangeError);
  });
});

describe("Songfess encoder & parser", () => {
  const validTrack = "AAAAAAAA-BBBB-4CCC-8DDD-EEEEEEEEEEEE";

  it("menyematkan dan memisahkan penanda lagu secara idempoten", () => {
    const encoded = encodeSongfessContent("Semangat uts teman-teman!", validTrack);
    expect(encoded).toBe(`Semangat uts teman-teman!\n[lagu:${validTrack.toLowerCase()}]`);

    const parsed = parseSongfessContent(encoded);
    expect(parsed).toEqual({
      text: "Semangat uts teman-teman!",
      trackId: validTrack.toLowerCase(),
    });

    // Re-encode tidak menggandakan tag lagu
    expect(encodeSongfessContent(encoded, validTrack)).toBe(encoded);
  });

  it("mengabaikan ID lagu tidak valid dan memotong teks panjang", () => {
    expect(encodeSongfessContent("Pesan biasa", "bukan-uuid")).toBe("Pesan biasa");
    const longEncoded = encodeSongfessContent("a".repeat(600), validTrack);
    const parsed = parseSongfessContent(longEncoded);
    expect(parsed.text.length).toBeLessThanOrEqual(MAX_SONGFESS_TEXT_LENGTH);
    expect(parsed.trackId).toBe(validTrack.toLowerCase());
  });
});

describe("Member slug contract", () => {
  it("menghindari rute admin terpesan dan menomori tabrakan nama secara deterministik", () => {
    expect(slugifyMemberName("Nadia Putri, S.Kom.")).toBe("nadia-putri-s-kom");
    expect(nextAvailableMemberSlug("Login", [])).toBe("login-2");
    expect(nextAvailableMemberSlug("Budi", ["budi", "budi-2"])).toBe("budi-3");
    // Mempertahankan slug lama bila masih varian nama yang sama
    expect(nextAvailableMemberSlug("Budi", ["budi"], "budi-2")).toBe("budi-2");

    const members = ensureMemberSlugs([
      { name: "Raka", slug: null },
      { name: "Raka", slug: null },
    ]);
    expect(members.map((m) => memberProfilePath(m))).toEqual([
      "/profil/raka",
      "/profil/raka-2",
    ]);
  });
});
