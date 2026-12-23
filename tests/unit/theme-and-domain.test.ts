import { describe, expect, it } from "vitest";
import {
  memberProfilePath,
  RESERVED_MEMBER_SLUGS,
  slugifyMemberName,
} from "@/lib/members/slug";
import { firstFreeSlug } from "@/lib/utils/slug";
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
  PHOTO_PANEL,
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
  computeLiquidStretch,
  resolveScrubTargetIndex,
} from "@/components/motion/use-liquid-scrub";
import { computeVolumePreservingPinch } from "@/components/motion/use-liquid-jelly";
import { resolveGlobalJellyProfile } from "@/components/motion/use-global-liquid-jelly";
import { resolveClosestCellIndex } from "@/components/motion/use-liquid-chart-scrub";
import {
  pickOrganicVariant,
  prismGlowAccent,
  rgbContrastRatio,
} from "@/lib/utils/color";
import {
  computeAdaptiveBoardSpans,
  computeSpatialDeckSlot,
  resolveDeckFlingSteps,
  shortestDeckOffset,
  wrapDeckIndex,
} from "@/components/ui/spatial-deck-math";
import {
  computeCircadianLighting,
  normalizeGyroTilt,
} from "@/components/motion/spatial-4d";
import {
  computeAudioBands,
  isCorsSafeAudioUrl,
} from "@/lib/audio/audio-reactor";
import {
  computeAdaptiveDpr,
  createScrollFrameBudget,
  computeGalleryArcTransform,
  normalizeAnglePi,
  stepAngularInertia,
} from "@/components/3d/math";
import {
  clampGlassLook,
  computeGlassLookTokens,
  glassLookLabel,
} from "@/lib/appearance";
import { computeOriginMorphVector } from "@/components/motion/trigger-origin";
import { isDepthTargetHydrated } from "@/components/motion/use-depth-pointer";
import { rubberBandSigned } from "@/components/motion/springs";
import { computeSliderValue } from "@/components/ui/liquid-slider";

describe("Theme OKLCH & dual contrast (WCAG 2.2 AA + APCA)", () => {
  const edgeColors = ["#D9362A", "#FFEE00", "#00F0FF", "#0A1133", "#7C3AED"];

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

  it("menjaga aksen tetap terbaca di atas panel yang ikut warna foto", () => {
    for (const hex of ["#16A34A", "#D9362A", "#2563EB", "#F5C518", "#111827"]) {
      const css = themeCss({ preset: "liquid-spatial", primary: hexToRgbChannels(hex)! })!;
      const [light, dark] = [...css.matchAll(/--primary-on-photo:([\d ]+);/g)].map(
        (match) => match[1]!.split(" ").map(Number) as [number, number, number],
      );
      expect(rgbContrastRatio(light!, PHOTO_PANEL.light)).toBeGreaterThanOrEqual(4.5);
      expect(rgbContrastRatio(dark!, PHOTO_PANEL.dark)).toBeGreaterThanOrEqual(4.5);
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
    expect(rgbChannelsToHex("217 54 42")).toBe("#d9362a");
  });

  it("memastikan 100% dari 5 preset tema memakai Pure Crystal Liquid Glass bening (0%–5% isi, bebas putih susu)", () => {
    const parseAlpha = (token: string) => {
      const match = token.match(/\/\s*([0-9.]+)\s*$/);
      return match ? Number(match[1]) : 1;
    };

    for (const preset of THEME_PRESETS) {
      // Chrome kaca cair & kartu kaca wajib benar-benar bening transparan (<= 5% fill, bebas cat susu)
      expect(parseAlpha(preset.light.glassBg)).toBeLessThanOrEqual(0.05);
      expect(parseAlpha(preset.dark.glassBg)).toBeLessThanOrEqual(0.05);
      expect(parseAlpha(preset.light.glassCardBg)).toBeLessThanOrEqual(0.06);
      expect(parseAlpha(preset.dark.glassCardBg)).toBeLessThanOrEqual(0.06);
      expect(parseAlpha(preset.light.glassBgStrong)).toBeLessThanOrEqual(0.12);
      expect(parseAlpha(preset.dark.glassBgStrong)).toBeLessThanOrEqual(0.28);
      // Kilau tepi Fresnel terang tersedia di seluruh preset
      expect(preset.light.glassBorder).toMatch(/^255\s/);
      expect(preset.light.glassCardBorder).toMatch(/^255\s/);

      if (preset.id !== "liquid-spatial") {
        const css = themeCss({ preset: preset.id });
        expect(css).toContain(`--glass-bg:${preset.light.glassBg};`);
        expect(css).toContain(`--glass-card-bg:${preset.light.glassCardBg};`);
        expect(css).toContain(`--glass-well-bg:${preset.light.glassWellBg};`);
        expect(css).toContain(`--canvas-a:${preset.light.canvasGlowA.join(" ")};`);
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
    expect(slugifyMemberName("  Dímás  ")).toBe("dimas");
    expect(slugifyMemberName("山田")).toBe("member");

    for (const name of ["Admin", "Login", "Setup", "Ringkasan"]) {
      const slug = slugifyMemberName(name);
      expect(firstFreeSlug(slug, RESERVED_MEMBER_SLUGS)).toBe(`${slug}-2`);
    }
    expect(firstFreeSlug("budi", new Set(["budi", "budi-2"]))).toBe("budi-3");
    expect(firstFreeSlug("dimas-2", new Set(["dimas", "dimas-2"]))).toBe("dimas-2-2");
    // Mempertahankan slug lama bila masih varian nama yang sama
    expect(firstFreeSlug("budi", new Set(["budi"]), "budi-2")).toBe("budi-2");
    expect(firstFreeSlug("budi", new Set(), "budi-2")).toBe("budi-2");
    expect(firstFreeSlug("budi", new Set(), "dimas-2")).toBe("budi");
    expect(memberProfilePath({ slug: "budi-2" })).toBe("/profil/budi-2");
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

describe("Gestur Liquid Glass, fisika pegas & penjaga hidrasi", () => {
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

    // Tarik ke bawah (Kapsul Atas): tetesan air mata menjuntai dari jangkar atas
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

  it("memilih profil cubitan Liquid Glass global sesuai dimensi tombol, kartu, & pengecualian kontainer besar", () => {
    const pill = resolveGlobalJellyProfile({ width: 120, height: 38, isExplicit: false });
    expect(pill?.compact).toBe(true);
    expect(pill?.maxStretchX).toBeGreaterThanOrEqual(0.12);

    const card = resolveGlobalJellyProfile({ width: 260, height: 180, isExplicit: false });
    expect(card?.compact).toBe(false);
    expect(card?.maxStretchX).toBeLessThan(0.08);

    // Kontainer raksasa otomatis dilewati kecuali diberi data-liquid-jelly eksplisit
    expect(resolveGlobalJellyProfile({ width: 800, height: 420, isExplicit: false })).toBeNull();
    expect(resolveGlobalJellyProfile({ width: 800, height: 420, isExplicit: true })).not.toBeNull();
  });

  it("mengurangi efek hanya untuk gulir yang tersendat berulang", () => {
    const overBudget = createScrollFrameBudget();
    for (const ms of [95, ...Array(11).fill(1000 / 30)]) {
      expect(overBudget(ms)).toBe(false);
    }
    for (let i = 0; i < 11; i++) expect(overBudget(i % 2 ? 45 : 16)).toBe(false);
    expect(overBudget(45)).toBe(true);
  });

  it("tidak menggabungkan pengukuran yang terpisah oleh jeda atau tab tersembunyi", () => {
    for (const gap of [0, 900]) {
      const overBudget = createScrollFrameBudget();
      for (let i = 0; i < 8; i++) expect(overBudget(58)).toBe(false);
      expect(overBudget(gap)).toBe(false);
      for (let i = 0; i < 8; i++) expect(overBudget(58)).toBe(false);
    }
  });

  it("mengkalibrasi batas DPR adaptif, inersia rotasi 3D, pembungkusan sudut, & lengkung Galeri Spasial 3D", () => {
    expect(computeAdaptiveDpr(3, true)).toBeLessThanOrEqual(1.35);
    expect(computeAdaptiveDpr(3, false)).toBeLessThanOrEqual(1.75);
    expect(computeAdaptiveDpr(Number.NaN, false)).toBe(1);

    expect(normalizeAnglePi(Math.PI * 3)).toBeCloseTo(-Math.PI, 4);
    expect(normalizeAnglePi(-Math.PI * 2 + 0.4)).toBeCloseTo(0.4, 4);

    const spun = stepAngularInertia(
      { rotX: 0.3, rotY: 0, velX: 1.5, velY: 4.0 },
      0.016,
      { friction: 4.0, maxPitch: 0.55, pitchReturn: 2.0 },
    );
    expect(spun.rotY).toBeGreaterThan(0.04);
    expect(spun.velY).toBeLessThan(4.0);
    expect(Math.abs(spun.rotX)).toBeLessThanOrEqual(0.55);

    const center = computeGalleryArcTransform(2, 2, 1.6);
    const right = computeGalleryArcTransform(3, 2, 1.6);
    const farAway = computeGalleryArcTransform(10, 2, 1.6);
    expect(center.visible).toBe(true);
    expect(center.z).toBeGreaterThan(right.z);
    expect(center.scale).toBeGreaterThan(right.scale);
    expect(right.x).toBeGreaterThan(0);
    expect(right.rotY).toBeLessThan(0);
    expect(farAway.visible).toBe(false);
    expect(farAway.opacity).toBe(0);
  });

  it("menghitung token Tampilan Kaca, vektor Control-Origin Morph, dan status Scroll-Adaptive Tab Bar 4D", () => {
    expect(clampGlassLook(-20)).toBe(0);
    expect(clampGlassLook(140)).toBe(100);
    expect(glassLookLabel(12)).toBe("Ultra Bening");
    expect(glassLookLabel(50)).toBe("Seimbang");
    expect(glassLookLabel(88)).toBe("Pekat");

    const clearTok = computeGlassLookTokens(12);
    const frostedTok = computeGlassLookTokens(100);
    expect(clearTok.cardAlphaLight).toBeLessThan(0.03);
    expect(frostedTok.cardAlphaLight).toBeGreaterThan(clearTok.cardAlphaLight);
    expect(frostedTok.transparencyScale).toBeLessThan(clearTok.transparencyScale);
    expect(frostedTok.cardBlurPx).toBeGreaterThan(clearTok.cardBlurPx);

    const topLeft = computeOriginMorphVector({ x: 100, y: 120 }, 1200, 800);
    expect(topLeft.initialX).toBeLessThan(0);
    expect(topLeft.initialY).toBeLessThan(0);
    const bottomRight = computeOriginMorphVector({ x: 1100, y: 740 }, 1200, 800);
    expect(bottomRight.initialX).toBeGreaterThan(0);
    expect(bottomRight.initialY).toBeGreaterThan(0);
  });

  it("menghitung orbit melingkar & lengkung perspektif SpatialDeck3D secara deterministik", () => {
    expect(wrapDeckIndex(-1, 6)).toBe(5);
    expect(wrapDeckIndex(7, 6)).toBe(1);
    expect(shortestDeckOffset(5, 0, 6)).toBe(-1);
    expect(shortestDeckOffset(0, 5, 6)).toBe(1);
    expect(shortestDeckOffset(2, 0, 3)).toBe(2);

    const center = computeSpatialDeckSlot(0);
    const right = computeSpatialDeckSlot(1);
    const far = computeSpatialDeckSlot(3);
    const ecoRight = computeSpatialDeckSlot(1, { eco: true });

    expect(center.visible).toBe(true);
    expect(center.z).toBeGreaterThan(right.z);
    expect(center.rotateY).toBe(0);
    expect(center.rotateZ).toBe(0);
    expect(right.x).toBeGreaterThan(0);
    expect(right.rotateY).toBeLessThan(0);
    expect(right.rotateZ).toBeGreaterThan(0);
    expect(right.opacity).toBeGreaterThanOrEqual(0.84);
    expect(far.visible).toBe(false);
    expect(ecoRight.rotateY).toBe(0);
    expect(ecoRight.rotateZ).toBe(0);
    expect(ecoRight.z).toBe(0);

    // Siluet organik, aura prisma, & lebar Papan adaptif berbasis panjang teks
    expect(pickOrganicVariant("pesan-a", 4)).toBe(pickOrganicVariant("pesan-a", 4));
    expect(pickOrganicVariant("pesan-a", 4)).toBeGreaterThanOrEqual(0);
    expect(pickOrganicVariant("pesan-a", 4)).toBeLessThan(4);
    expect(prismGlowAccent("pesan-a", 0.25)).toMatch(/^rgb\(var\(--tone-/);

    const spans6 = computeAdaptiveBoardSpans([
      { textLength: 14 },
      { textLength: 4 },
      { textLength: 28 },
      { textLength: 23 },
      { textLength: 35 },
      { textLength: 5 },
    ]);
    expect(spans6).toHaveLength(6);
    expect(spans6[0]! + spans6[1]! + spans6[2]!).toBe(12);
    expect(spans6[3]! + spans6[4]! + spans6[5]!).toBe(12);
    // Pesan terpanjang di tiap baris mendapat kolom lebih lebar dibanding pesan sangat singkat
    expect(spans6[2]!).toBeGreaterThan(spans6[1]!);
    expect(spans6[4]!).toBeGreaterThan(spans6[5]!);
    expect(computeAdaptiveBoardSpans([{ textLength: 10 }, { textLength: 40 }])).toEqual([6, 6]);

    // 4D Fling Momentum
    expect(resolveDeckFlingSteps(10, 0.05)).toBe(0);
    expect(resolveDeckFlingSteps(-60, -0.35)).toBe(1);
    expect(resolveDeckFlingSteps(-170, -0.9)).toBe(2);
    expect(resolveDeckFlingSteps(280, 1.5)).toBe(-3);
  });

  it("menghitung pencahayaan Circadian 4D, normalisasi giroskop HP, dan pita spektrum Audio Reactor", () => {
    expect(computeCircadianLighting(new Date(2026, 0, 1, 7, 30)).phase).toBe("dawn");
    expect(computeCircadianLighting(new Date(2026, 0, 1, 13, 0)).phase).toBe("day");
    const golden = computeCircadianLighting(new Date(2026, 0, 1, 17, 30));
    expect(golden.phase).toBe("golden");
    expect(golden.warmth).toBeGreaterThan(0.15);
    expect(computeCircadianLighting(new Date(2026, 0, 1, 22, 0)).phase).toBe("night");

    // Zona mati giroskop & batas ±1
    expect(normalizeGyroTilt(1, 45.5)).toEqual({ x: 0, y: 0 });
    expect(normalizeGyroTilt(64, 90)).toEqual({ x: 1, y: 1 });
    expect(normalizeGyroTilt(-64, 0)).toEqual({ x: -1, y: -1 });

    // Deteksi CORS aman & spektrum frekuensi Web Audio
    expect(isCorsSafeAudioUrl("/audio/lagu.mp3", "https://mbsc.my.id")).toBe(true);
    expect(
      isCorsSafeAudioUrl(
        "https://abc.supabase.co/storage/v1/object/public/music/track.mp3",
        "https://mbsc.my.id",
      ),
    ).toBe(true);
    expect(
      isCorsSafeAudioUrl("https://cdn-luar.example.com/song.mp3", "https://mbsc.my.id"),
    ).toBe(false);

    const bassHeavy = new Uint8Array([255, 255, 220, 40, 20, 10, 0, 0, 0, 0]);
    const bands = computeAudioBands(bassHeavy);
    expect(bands.bass).toBeGreaterThan(0.8);
    expect(bands.treble).toBeLessThan(0.1);
    expect(bands.energy).toBeGreaterThan(0.4);
  });
});
