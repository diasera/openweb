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
  THEME_PRESETS,
  THEME_PRESET_IDS,
  themeCss,
} from "@/lib/theme";
import {
  eventDateTile,
  formatCalendarDate,
  formatEventSchedule,
  formatSiteDate,
  timeZoneLabel,
} from "@/lib/utils/time";
import {
  computeSnellBezelProfile,
  convexSquircleHeight,
  generateLiquidGlassBuffers,
} from "@/lib/liquid-glass/optics";
import {
  computeLiquidStretch,
  resolveScrubTargetIndex,
} from "@/components/motion/use-liquid-scrub";
import { computeVolumePreservingPinch } from "@/components/motion/use-liquid-jelly";
import { resolveClosestCellIndex } from "@/components/motion/use-liquid-chart-scrub";
import { isDepthTargetHydrated } from "@/components/motion/use-depth-pointer";
import { rubberBandSigned } from "@/components/motion/springs";
import { computeSliderValue } from "@/components/ui/liquid-slider";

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
    expect(css).toContain("--glass-card-bg:");
    expect(css).toContain("--glass-card-border:");
    expect(rgbChannelsToHex("230 0 35")).toBe("#e60023");
  });

  it("memastikan 100% dari 5 preset tema memakai material Liquid Glass bening (bukan kaca susu lama)", () => {
    const parseAlpha = (token: string) => {
      const match = token.match(/\/\s*([0-9.]+)\s*$/);
      return match ? Number(match[1]) : 1;
    };

    for (const preset of THEME_PRESETS) {
      // Chrome kaca cair harus jernih (alpha <= 0.28 di Light, <= 0.36 di Dark)
      expect(parseAlpha(preset.light.glassBg)).toBeLessThanOrEqual(0.28);
      expect(parseAlpha(preset.dark.glassBg)).toBeLessThanOrEqual(0.36);
      // Tepi Fresnel terang di Light (bukan border hitam pekat tema lama)
      expect(preset.light.glassBorder).toMatch(/^255\s/);
      expect(preset.light.glassCardBorder).toMatch(/^255\s/);

      if (preset.id !== "liquid-spatial") {
        const css = themeCss({ preset: preset.id });
        expect(css).toContain(`--glass-bg:${preset.light.glassBg};`);
        expect(css).toContain(`--glass-card-bg:${preset.light.glassCardBg};`);
        expect(css).toContain(`--glass-card-border:${preset.light.glassCardBorder};`);
        expect(css).toContain(`--glass-bg:${preset.dark.glassBg};`);
        expect(css).toContain(`--glass-card-bg:${preset.dark.glassCardBg};`);
      }
    }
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

describe("Deterministic site time formatting (hydration-safe)", () => {
  it("menghasilkan label tanggal, jadwal, ubin, dan zona waktu yang bebas drift ICU", () => {
    // 17 Agustus 2026 12:00 UTC = 17 Agu 2026 19:00 WIB (Senin)
    const isoStart = "2026-08-17T12:00:00.000Z";
    const isoEnd = "2026-08-17T14:30:00.000Z";
    expect(formatSiteDate(isoStart)).toBe("17 Agu 2026");
    expect(formatSiteDate(isoStart, "monthYear")).toBe("Agustus 2026");
    expect(formatSiteDate(isoStart, "dayMonth")).toBe("17 Agu");
    expect(formatCalendarDate("2026-08-17")).toBe("17 Agu 2026");
    expect(eventDateTile(isoStart)).toEqual({ day: "17", month: "Agu" });
    expect(timeZoneLabel("Asia/Jakarta")).toBe("WIB");
    expect(timeZoneLabel("Asia/Makassar")).toBe("WITA");
    expect(timeZoneLabel("Asia/Jayapura")).toBe("WIT");
    expect(formatEventSchedule(isoStart, isoEnd)).toBe(
      "Sen, 17 Agu 2026 · 19.00–21.30 WIB",
    );
  });
});

describe("Liquid Glass Snell & convex squircle optical profile", () => {
  it("menghasilkan kurva permukaan monoton dengan pembiasan tertinggi di bibir dan nol di tengah", () => {
    expect(convexSquircleHeight(0)).toBe(0);
    expect(convexSquircleHeight(1)).toBe(1);
    expect(convexSquircleHeight(0.25)).toBeGreaterThan(0.8);

    const { profile, maxDisplacement } = computeSnellBezelProfile(18, 26, 1.5, 64);
    expect(maxDisplacement).toBeGreaterThan(15);
    expect(profile[0]).toBeGreaterThan(profile[profile.length - 1]!);
    expect(profile[profile.length - 1]).toBeLessThan(0.05);
  });

  it("membangkitkan buffer RGBA Uint32Array simetris dengan pusat netral dan bibir Fresnel terang", () => {
    const buf = generateLiquidGlassBuffers({
      width: 320,
      height: 56,
      radius: 28,
      variant: "clear",
    });
    expect(buf.displacement.length).toBe(buf.width * buf.height * 4);
    expect(buf.specular.length).toBe(buf.width * buf.height * 4);

    // Pusat kaca datar: pembiasan netral (128, 128) & specular alpha = 0
    const cx = Math.floor(buf.width / 2);
    const cy = Math.floor(buf.height / 2);
    const centerOff = (cy * buf.width + cx) * 4;
    expect(buf.displacement[centerOff]).toBe(128);
    expect(buf.displacement[centerOff + 1]).toBe(128);
    expect(buf.displacement[centerOff + 3]).toBe(255);
    expect(buf.specular[centerOff + 3]).toBe(0);

    // Bibir atas dekat tepi: pembiasan Y positif (menarik piksel ke bawah/dalam) & Fresnel > 0
    const topLipOff = (2 * buf.width + cx) * 4;
    expect(buf.displacement[topLipOff + 1]).toBeGreaterThan(140);
    expect(buf.specular[topLipOff + 3]).toBeGreaterThan(40);
  });

  it("menghitung target indeks dan peregangan squash-and-stretch untuk geser Liquid Glass", () => {
    const slots = [
      { x: 4, y: 4, w: 60, h: 44 },
      { x: 68, y: 4, w: 60, h: 44 },
      { x: 132, y: 4, w: 60, h: 44 },
    ];
    expect(resolveScrubTargetIndex(slots, 10)).toBe(0);
    expect(resolveScrubTargetIndex(slots, 95)).toBe(1);
    expect(resolveScrubTargetIndex(slots, 200)).toBe(2);

    const idle = computeLiquidStretch(0, false);
    expect(idle.scaleX).toBe(1);
    expect(idle.scaleY).toBe(1);

    const fastDrag = computeLiquidStretch(950, true);
    expect(fastDrag.scaleX).toBeGreaterThan(1.18);
    expect(fastDrag.scaleY).toBeLessThan(1.06);

    // Pop-out hold saat jari menahan tetesan: membesar menonjol di atas batas kapsul
    const tabHold = computeLiquidStretch(0, true, 1.24);
    expect(tabHold.scaleX).toBeCloseTo(1.24, 2);
    expect(tabHold.scaleY).toBeCloseTo(1.24, 2);
  });

  it("menjaga volume kaca (scaleX * scaleY ≈ 1) pada cubitan jeli vertikal & over-drag horizontal", () => {
    expect(rubberBandSigned(0, 20)).toBe(0);
    expect(rubberBandSigned(200, 20)).toBeGreaterThan(15);
    expect(rubberBandSigned(200, 20)).toBeLessThan(20);
    expect(rubberBandSigned(-200, 20)).toBeCloseTo(-rubberBandSigned(200, 20), 6);

    const rest = computeVolumePreservingPinch(0, 0);
    expect(rest.scaleX).toBe(1);
    expect(rest.scaleY).toBe(1);
    expect(rest.intensity).toBe(0);

    // Tarik ke atas (Tab Bar): melar vertikal & mencubit pinggang menyempit, jangkar bawah
    const pullUp = computeVolumePreservingPinch(0, -100, {
      maxShiftX: 8,
      maxShiftY: 18,
      maxStretchX: 0.08,
      maxStretchY: 0.21,
      volumeFactor: 0.84,
    });
    expect(pullUp.y).toBeLessThan(-12);
    expect(pullUp.scaleY).toBeGreaterThan(1.12);
    expect(pullUp.scaleX).toBeLessThan(0.92);
    expect(pullUp.originY).toBe("100%");
    const upArea = pullUp.scaleX * pullUp.scaleY;
    expect(upArea).toBeGreaterThan(0.95);
    expect(upArea).toBeLessThan(1.06);

    // Tarik ke bawah (Dynamic Island): tetesan air mata menjuntai dari jangkar atas
    const pullDown = computeVolumePreservingPinch(0, 80, {
      maxShiftX: 0,
      maxShiftY: 22,
      maxStretchX: 0,
      maxStretchY: 0.16,
      volumeFactor: 0.84,
    });
    expect(pullDown.y).toBeGreaterThan(12);
    expect(pullDown.scaleY).toBeGreaterThan(1.08);
    expect(pullDown.scaleX).toBeLessThan(0.94);
    expect(pullDown.originY).toBe("0%");

    // Over-drag ke kanan: melebar horizontal & menyempit vertikal, jangkar kiri
    const overRight = computeVolumePreservingPinch(80, 0, {
      maxShiftX: 11,
      maxShiftY: 0,
      maxStretchX: 0.09,
      maxStretchY: 0,
      volumeFactor: 0.84,
    });
    expect(overRight.x).toBeGreaterThan(7);
    expect(overRight.scaleX).toBeGreaterThan(1.05);
    expect(overRight.scaleY).toBeLessThan(0.96);
    expect(overRight.originX).toBe("0%");
  });

  it("mengkuantisasi posisi LiquidSlider secara presisi termasuk step desimal dan batas tepi", () => {
    // Rentang integer -100..100
    expect(computeSliderValue(100, 100, 200, -100, 100, 1)).toBe(-100);
    expect(computeSliderValue(200, 100, 200, -100, 100, 1)).toBe(0);
    expect(computeSliderValue(300, 100, 200, -100, 100, 1)).toBe(100);
    // Clamping di luar batas track
    expect(computeSliderValue(20, 100, 200, 0, 100, 1)).toBe(0);
    expect(computeSliderValue(500, 100, 200, 0, 100, 1)).toBe(100);
    // Step desimal 0.1 (straighten / audio seek) bebas artefak floating-point
    expect(computeSliderValue(150, 100, 200, 0, 10, 0.1)).toBe(2.5);
    expect(computeSliderValue(100, 100, 0, -45, 45, 0.1)).toBe(-45);
  });

  it("memilih sel terdekat 1D (grafik batang/dot) dan 2D (heatmap) pada useLiquidChartScrub", () => {
    expect(resolveClosestCellIndex([], 50, 50)).toBe(-1);
    const grid2x2 = [
      { left: 0, right: 20, top: 0, bottom: 20 },
      { left: 24, right: 44, top: 0, bottom: 20 },
      { left: 0, right: 20, top: 24, bottom: 44 },
      { left: 24, right: 44, top: 24, bottom: 44 },
    ];
    // 1D hanya memakai sumbu X
    expect(resolveClosestCellIndex(grid2x2.slice(0, 2), 36)).toBe(1);
    // 2D memilih kuadran kanan bawah (indeks 3)
    expect(resolveClosestCellIndex(grid2x2, 35, 35)).toBe(3);
    // 2D memilih kuadran kiri bawah (indeks 2)
    expect(resolveClosestCellIndex(grid2x2, 8, 36)).toBe(2);
  });

  it("menahan mutasi useDepthPointer sampai dokumen & kontainer MotionPage selesai hidrasi", () => {
    const hydratedRoots = new WeakSet<HTMLElement>();
    const fakeRouteRoot = {} as HTMLElement;
    const insidePage = {
      closest: (sel: string) => (sel === ".route-motion" ? fakeRouteRoot : null),
    };
    const chromeControl = {
      closest: () => null,
    };

    // Saat HTML/RSC masih loading: tidak boleh memutasi apa pun
    expect(isDepthTargetHydrated(insidePage, hydratedRoots, "loading")).toBe(false);
    expect(isDepthTargetHydrated(chromeControl, hydratedRoots, "loading")).toBe(false);

    // Setelah interactive, chrome layout (di luar .route-motion) boleh aktif,
    // tetapi elemen di dalam .route-motion WAJIB menunggu registrasi MotionPage
    expect(isDepthTargetHydrated(chromeControl, hydratedRoots, "interactive")).toBe(true);
    expect(isDepthTargetHydrated(insidePage, hydratedRoots, "interactive")).toBe(false);

    // Setelah MotionPage commit useEffect -> baru diizinkan
    hydratedRoots.add(fakeRouteRoot);
    expect(isDepthTargetHydrated(insidePage, hydratedRoots, "interactive")).toBe(true);
    expect(isDepthTargetHydrated(insidePage, hydratedRoots, "complete")).toBe(true);
  });
});
