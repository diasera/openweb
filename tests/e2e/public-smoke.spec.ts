import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "@playwright/test";
import { masonryImageSizes } from "@/components/ui/masonry";
import { responsiveImageSizes } from "@/lib/media/display";
import nextConfig from "../../next.config";

const PUBLIC_ROUTES = [
  "/",
  "/galeri",
  "/blog",
  "/anggota",
  "/agenda",
  "/pesan",
  "/kilas-balik",
  "/tentang",
  // Banyak foto, dan video.
  "/pin/g1",
  "/pin/g3",
] as const;

const A11Y_ROUTES = [
  "/",
  "/galeri",
  "/pin/g1",
  "/blog",
  "/profil",
  "/buat",
  "/pesan",
  "/kilas-balik",
  "/tentang",
] as const;

test.describe("Smoke & runtime integrity (demo mode)", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`rute ${route} merender tanpa pageerror atau console error`, async ({ page }) => {
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on("pageerror", (error) => pageErrors.push(error.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      });

      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status()).toBe(200);
      const main = page.locator("#main-content");
      await expect(main).toHaveCount(1);
      await expect(main).toBeVisible();

      expect(pageErrors, `Uncaught pageerror di ${route}`).toEqual([]);
      expect(consoleErrors, `Console error di ${route}`).toEqual([]);
    });
  }

  test("gerakan kursor agresif di atas Hero saat hidrasi tidak memicu hydration mismatch", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto("/", { waitUntil: "domcontentloaded" });
    // Sapu kursor melintasi area Hero persis selama segmen halaman terhidrasi
    for (let x = 240; x <= 960; x += 120) {
      await page.mouse.move(x, 260);
    }
    await page.waitForLoadState("networkidle");
    await expect(page.locator("[data-site-hero]")).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test("halaman 404 merender PrismaticDisplay dan tombol kembali", async ({ page }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    const response = await page.goto("/rute-tidak-ditemukan-404-test", {
      waitUntil: "networkidle",
    });
    expect(response?.status()).toBe(404);
    await expect(page.getByText("404").first()).toBeVisible();
    await expect(page.getByRole("button", { name: /Cari di situs/i })).toBeVisible();
    expect(pageErrors).toEqual([]);
  });
});

test.describe("Keyboard & dialog interactions", () => {
  test("Pencarian cepat terbuka lewat Ctrl+K tanpa menggeser layout <main> dan tertutup dengan Escape", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    const beforeTop = await page
      .locator("#main-content")
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));

    await page.keyboard.press("Control+k");

    const combobox = page.getByRole("combobox");
    await expect(combobox).toBeVisible();

    const afterTop = await page
      .locator("#main-content")
      .evaluate((el) => Math.round(el.getBoundingClientRect().top));
    expect(Math.abs(afterTop - beforeTop)).toBeLessThanOrEqual(2);

    await page.keyboard.press("Escape");
    await expect(combobox).toHaveCount(0);
  });

  test("Kilas Balik Story Deck terbuka di top-layer dialog dan menutup dengan Escape", async ({
    page,
  }) => {
    await page.goto("/kilas-balik", { waitUntil: "networkidle" });
    const deckButton = page.getByRole("button", { name: /Putar Mode Story/i });
    await expect(deckButton).toBeVisible();
    await deckButton.click();

    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();

    await page.keyboard.press("Escape");
    await expect(dialog).toHaveCount(0);
  });

  test("Liquid Glass chrome aktif tanpa CSS Backdrop Root di desktop & mobile", async ({
    page,
  }) => {
    // 1. Desktop: Kapsul Atas memakai mesin Optical Crystal Liquid Glass v2 (bebas washout putih susu)
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForFunction(() => {
      const pane = document.querySelector<HTMLElement>(
        'header[data-dynamic-island] .crystal-glass[data-optical-engine="crystal-v2"]',
      );
      return Boolean(pane && /blur\(/.test(getComputedStyle(pane).backdropFilter));
    });

    // Latar desktop dimuat setelah hidrasi dan terpisah dari kaca navigasi.
    await expect(page.locator("canvas[data-liquid-backdrop]")).toBeAttached();
    const desktopGlass = await page.evaluate(() => {
      const header = document.querySelector<HTMLElement>("header[data-dynamic-island]");
      const pane = header?.querySelector<HTMLElement>(
        '.crystal-glass[data-optical-engine="crystal-v2"]',
      );
      const wrapper = header?.parentElement;
      const paneStyle = pane ? getComputedStyle(pane) : null;
      const rimStyle = pane ? getComputedStyle(pane, "::before") : null;
      const wrapperStyle = wrapper ? getComputedStyle(wrapper) : null;
      const backdrop = document.querySelector<HTMLCanvasElement>("canvas[data-liquid-backdrop]");
      const heroLinks = document.querySelectorAll("[data-site-hero] a").length;
      return {
        backdropFilter: paneStyle?.backdropFilter ?? "none",
        rimBorderImage: rimStyle?.borderImageSource ?? "none",
        wrapperViewTransition: wrapperStyle?.viewTransitionName ?? "none",
        wrapperOpacity: wrapperStyle?.opacity ?? "0",
        hasBackdropCanvas: Boolean(backdrop),
        heroLinks,
      };
    });

    expect(desktopGlass.backdropFilter).toMatch(/blur\(/);
    expect(desktopGlass.backdropFilter).toMatch(/saturate\(/);
    // Bebas washout putih susu (contrast >= 1, bukan contrast(0.78))
    expect(desktopGlass.backdropFilter).not.toMatch(/contrast\(0\./);
    // Tepi Fresnel vektor murni (0 border-image bitmap)
    expect(desktopGlass.rimBorderImage).toBe("none");
    expect(desktopGlass.wrapperViewTransition).toBe("none");
    expect(desktopGlass.wrapperOpacity).toBe("1");
    expect(desktopGlass.hasBackdropCanvas).toBe(true);
    // Foto Hero bebas tombol overlay yang menutupi gambar utama
    expect(desktopGlass.heroLinks).toBe(0);

    // 2. Mobile: Split Capsule Tab Bar & + Orb memakai Optical Crystal v2 tanpa Backdrop Root
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => {
      const pane = document.querySelector<HTMLElement>(
        'nav[aria-label="Navigasi utama"] .floating-tabbar .crystal-glass',
      );
      return Boolean(pane && /blur\(/.test(getComputedStyle(pane).backdropFilter));
    });

    const mobileGlass = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>('nav[aria-label="Navigasi utama"]');
      const barPane = nav?.querySelector<HTMLElement>(".floating-tabbar .crystal-glass");
      const fabPane = nav?.querySelector<HTMLElement>("[data-tab-fab]");
      const navStyle = nav ? getComputedStyle(nav) : null;
      const barStyle = barPane ? getComputedStyle(barPane) : null;
      const fabStyle = fabPane ? getComputedStyle(fabPane) : null;
      const barRect = barPane?.getBoundingClientRect();
      const fabRect = fabPane?.getBoundingClientRect();
      return {
        navViewTransition: navStyle?.viewTransitionName ?? "none",
        navOpacity: navStyle?.opacity ?? "0",
        barBackdropFilter: barStyle?.backdropFilter ?? "none",
        fabBackdropFilter: fabStyle?.backdropFilter ?? "none",
        barWidth: Math.round(barRect?.width ?? 0),
        barHeight: Math.round(barRect?.height ?? 0),
        fabWidth: Math.round(fabRect?.width ?? 0),
        fabHeight: Math.round(fabRect?.height ?? 0),
      };
    });

    expect(mobileGlass.navViewTransition).toBe("none");
    expect(mobileGlass.navOpacity).toBe("1");
    expect(mobileGlass.barBackdropFilter).toMatch(/blur\(/);
    expect(mobileGlass.barBackdropFilter).toMatch(/saturate\(/);
    // Tombol Buat duduk di atas kaca bilah, jadi tidak menyaring latar untuk kedua kalinya.
    expect(mobileGlass.fabBackdropFilter).toBe("none");
    expect(mobileGlass.barWidth).toBeGreaterThanOrEqual(200);
    expect(mobileGlass.barHeight).toBe(56);
    expect(mobileGlass.fabWidth).toBe(44);
    expect(mobileGlass.fabHeight).toBe(44);
    const pane = page.locator(".floating-tabbar .crystal-glass");
    await expect(pane).toHaveAttribute("data-glass-clarity", "chrome");
    expect(await pane.evaluate((el) => getComputedStyle(el, "::after").backgroundImage))
      .toContain("linear-gradient");
    await page.emulateMedia({ forcedColors: "active" });
    await expect.poll(() => pane.evaluate((el) => getComputedStyle(el, "::after").content))
      .toBe("none");
  });

  test("Kapsul Atas di mobile tidak pernah kosong atau hilang ikon saat pindah menu cepat", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });

    const island = page.locator("header[data-dynamic-island]");
    const tabSequence = [
      { idx: 1, url: /\/galeri/, expectedTitle: /Galeri/i },
      { idx: 2, url: /\/blog/, expectedTitle: /Blog/i },
      { idx: 3, url: /\/profil/, expectedTitle: /Profil/i },
      { idx: 0, url: /\/$/, expectedTitle: /.+/ },
      { idx: 3, url: /\/profil/, expectedTitle: /Profil/i },
    ];

    for (const step of tabSequence) {
      await page.locator(`nav[aria-label="Navigasi utama"] [data-tab-index="${step.idx}"]`).click();
      await page.waitForURL(step.url, { timeout: 8000 });
      await page.waitForTimeout(160);

      // Pastikan judul/tombol ekspansi DAN seluruh ikon utilitas tetap tampil 100% (opacity 1)
      const trigger = island.locator('button[aria-haspopup="dialog"]').first();
      const searchBtn = island.getByRole("button", { name: /Cari di situs/i });
      await expect(trigger).toBeVisible();
      await expect(trigger).toContainText(step.expectedTitle);
      await expect(searchBtn).toBeVisible();

      const opacityCheck = await island.evaluate((el) => {
        const inner = el.querySelector<HTMLElement>("div > div");
        return {
          headerOpacity: getComputedStyle(el).opacity,
          contentOpacity: inner ? getComputedStyle(inner).opacity : "0",
          svgCount: el.querySelectorAll("svg").length,
        };
      });
      expect(opacityCheck.headerOpacity).toBe("1");
      expect(opacityCheck.contentOpacity).toBe("1");
      expect(opacityCheck.svgCount).toBeGreaterThanOrEqual(2);
    }

    // Pastikan setelah animasi tap selesai (420ms), cutout clip-path Tab Bar
    // kembali ke "none" sehingga tab aktif (Profil) tidak pernah terpotong.
    await page.waitForTimeout(420);
    const tabBarCheck = await page.evaluate(() => {
      const bar = document.querySelector<HTMLElement>('nav[aria-label="Navigasi utama"] .floating-tabbar');
      const baseLayer = bar?.querySelector<HTMLElement>("[data-tabbar-base]");
      return {
        lifted: bar?.getAttribute("data-lifted"),
        baseClip: baseLayer ? getComputedStyle(baseLayer).clipPath : "missing",
      };
    });
    expect(tabBarCheck.lifted).toBeNull();
    expect(tabBarCheck.baseClip).toBe("none");
  });
});

test.describe("Jaringan terputus saat situs dipakai", () => {
  /** Formulir Buat Pin yang sudah berisi satu foto dan judul, siap dikirim. */
  async function fillPinForm(page: Page) {
    await page.goto("/buat", { waitUntil: "networkidle" });
    const png = await page.evaluate(() => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 64;
      canvas.getContext("2d")!.fillRect(0, 0, 32, 32);
      return canvas.toDataURL("image/png").split(",")[1];
    });
    await page
      .locator('input[type="file"]')
      .first()
      .setInputFiles({ name: "foto.png", mimeType: "image/png", buffer: Buffer.from(png, "base64") });
    const title = page.locator('[name="title"]');
    await title.fill("Judul yang harus bertahan");
    const submit = page.getByRole("button", { name: "Bagikan Pin" });
    await expect(submit).toBeEnabled();
    return { title, submit };
  }

  test("kiriman Pin mendapat pesan yang jelas dan isiannya tidak hilang", async ({
    page,
    context,
  }) => {
    const { title, submit } = await fillPinForm(page);
    await context.setOffline(true);
    await submit.click();
    await expect(page.getByText("Tidak dapat terhubung. Periksa koneksi").first()).toBeVisible();
    await expect(title).toHaveValue("Judul yang harus bertahan");
    await expect(submit).toBeEnabled();
  });

  test("editor foto yang belum terunduh tidak menghapus isian formulir", async ({
    page,
    context,
  }) => {
    const { title } = await fillPinForm(page);
    const edit = page.getByRole("button", { name: "Edit foto" }).first();
    await context.setOffline(true);
    await edit.click();
    await expect(page.getByText("Belum bisa dibuka").first()).toBeVisible();
    await expect(title).toHaveValue("Judul yang harus bertahan");

    await context.setOffline(false);
    await edit.click();
    await expect(page.getByRole("dialog", { name: "Edit foto" })).toBeVisible();
    await expect(title).toHaveValue("Judul yang harus bertahan");
  });

  const PARTS: ReadonlyArray<{
    name: string;
    width: number;
    open: (page: Page) => Promise<void>;
    opened: (page: Page) => Locator;
  }> = [
    {
      name: "panel cepat",
      width: 1280,
      open: (page) => page.keyboard.press("Control+k"),
      opened: (page) => page.getByRole("combobox"),
    },
    {
      name: "pemutar musik",
      width: 1280,
      open: (page) =>
        page
          .getByRole("button", { name: /Aktifkan musik|Buka pemutar musik/ })
          .first()
          .click({ timeout: 2_000 }),
      opened: (page) => page.getByRole("button", { name: "Tutup pemutar musik" }),
    },
    {
      name: "menu tahan tombol Buat",
      width: 390,
      open: (page) => page.locator("[data-tab-fab]").dispatchEvent("contextmenu"),
      opened: (page) => page.getByRole("menuitem", { name: "Pesan Anonim" }),
    },
  ];
  for (const { name, width, open, opened } of PARTS) {
    test(`${name} yang gagal diunduh tidak merusak halaman, lalu terbuka setelah tersambung`, async ({
      page,
      context,
    }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/galeri", { waitUntil: "networkidle" });
      await context.setOffline(true);
      await open(page);
      await expect(page.getByText("Periksa koneksi lalu coba lagi").first()).toBeVisible();
      await expect(page.locator("#main-content")).toBeVisible();

      await context.setOffline(false);
      // Bisa juga sudah terbuka sendiri: unduhannya diulang sekali, tepat saat tersambung.
      await expect(async () => {
        if (!(await opened(page).isVisible())) await open(page);
        await expect(opened(page)).toBeVisible({ timeout: 2_000 });
      }).toPass({ timeout: 20_000 });
    });
  }

  /** Gagalkan berkas yang tidak disebut di HTML halamannya, yaitu yang diunduh belakangan. */
  async function failLateDownloads(page: Page) {
    let html = "";
    let failing = true;
    let failed = 0;
    await page.route("**/_next/static/chunks/**", (route) => {
      if (!failing || html.includes(new URL(route.request().url()).pathname)) return route.continue();
      failed += 1;
      return route.abort();
    });
    return {
      open: async (path: string) => {
        html = await (await page.request.get(path)).text();
        failed = 0;
        await page.goto(path, { waitUntil: "networkidle" });
        expect(failed, `berkas yang digagalkan di ${path}`).toBeGreaterThan(0);
      },
      recover: () => {
        failing = false;
      },
    };
  }

  test("halaman tetap utuh walau semua yang diunduh belakangan gagal", async ({ page }) => {
    const downloads = await failLateDownloads(page);
    for (const path of ["/", "/galeri?view=3d", "/pesan", "/kilas-balik"]) {
      await downloads.open(path);
      await expect(page.locator("#main-content")).toBeVisible();
      await expect(page.locator("header[data-dynamic-island]")).toBeVisible();
      await expect(page.getByText("Halaman belum bisa dimuat")).toHaveCount(0);
    }
  });

  test("panel yang masuk dengan animasi terlihat setelah pustaka animasinya sempat gagal", async ({
    page,
  }) => {
    const downloads = await failLateDownloads(page);
    await downloads.open("/galeri");
    downloads.recover();
    await page.keyboard.press("Control+k");
    const panel = page.getByRole("dialog", { name: "Panel cepat situs" });
    await expect
      .poll(() =>
        panel.evaluate((element) => {
          let opacity = 1;
          for (let node: Element | null = element; node; node = node.parentElement) {
            opacity *= Number(getComputedStyle(node).opacity);
          }
          return opacity;
        }),
      )
      .toBe(1);
  });
});

test.describe("Interaksi gerak & gestur Liquid Glass", () => {
  test.use({ reducedMotion: "no-preference" });

  test("interaksi Liquid Glass kursor & geser (Fresnel pointer, Tab Bar scrub, tarik-bawah Kapsul Atas)", async ({
    page,
  }) => {
    // Menguji 6 rute & 7 gestur beruntun dalam satu alur.
    test.slow();
    // 1. Desktop: kilau Fresnel --lg-x/--lg-y aktif mengikuti kursor pada permukaan kaca
    await page.setViewportSize({ width: 1280, height: 820 });
    await page.goto("/", { waitUntil: "networkidle" });
    await page.waitForTimeout(300);

    const heroCard = page.locator("[data-site-hero] .glass-card").first();
    const box = await heroCard.boundingBox();
    expect(box).not.toBeNull();
    await expect(async () => {
      await page.mouse.move(box!.x + box!.width * 0.25, box!.y + box!.height * 0.35);
      await page.mouse.move(box!.x + box!.width * 0.62, box!.y + box!.height * 0.45, {
        steps: 4,
      });
      await expect(heroCard).toHaveAttribute("data-liquid-lit", "", { timeout: 600 });
    }).toPass({ timeout: 6000 });

    const litState = await heroCard.evaluate((el) => ({
      lgX: el.style.getPropertyValue("--lg-x"),
      lgY: el.style.getPropertyValue("--lg-y"),
    }));
    expect(litState.lgX).toMatch(/%$/);
    expect(litState.lgY).toMatch(/%$/);

    // 1a. Desktop: tombol kaca biasa ("Lihat semua") & hitung mundur EventCard mendukung cubit/geser elastis
    const seeAllBtn = page.getByRole("link", { name: /Lihat semua/i }).first();
    await seeAllBtn.evaluate((el) => el.scrollIntoView({ block: "center" }));
    // Tunggu posisi stabil dan pastikan kursor benar-benar mengenai tautan
    // setelah animasi bagian yang mengikuti posisi gulir.
    await seeAllBtn.hover();
    const sb = await seeAllBtn.boundingBox();
    expect(sb).not.toBeNull();
    await page.mouse.down();
    await page.mouse.move(sb!.x + sb!.width / 2 + 24, sb!.y + sb!.height / 2 + 10, { steps: 6 });
    await expect(seeAllBtn).toHaveAttribute("data-pinching", "true");
    await page.mouse.up();
    await expect(page).toHaveURL(/\/$/);

    const countdownTrack = page.locator("[data-countdown-scrub]").first();
    if ((await countdownTrack.count()) > 0) {
      await countdownTrack.scrollIntoViewIfNeeded();
      await expect(countdownTrack.locator("span[data-lifted]")).toBeAttached();
      const unit0 = countdownTrack.locator('[data-countdown-unit="0"]');
      const unit2 = countdownTrack.locator('[data-countdown-unit="2"]');
      const u0 = await unit0.boundingBox();
      const u2 = await unit2.boundingBox();
      expect(u0 && u2).toBeTruthy();
      await page.mouse.move(u0!.x + u0!.width / 2, u0!.y + u0!.height / 2);
      await page.mouse.down();
      await page.mouse.move(u2!.x + u2!.width / 2, u2!.y + u2!.height / 2, { steps: 8 });
      await expect(countdownTrack).toHaveAttribute("data-lifted", "true");
      await page.mouse.up();
      await expect(unit2).toHaveAttribute("aria-pressed", "true");
    }

    // 1b. Desktop: geser horizontal di Desktop Top Bar meluncur dari Beranda -> Blog
    const desktopTab0 = page.locator('nav[aria-label="Navigasi desktop"] [data-desktop-tab="0"]');
    const desktopTab2 = page.locator('nav[aria-label="Navigasi desktop"] [data-desktop-tab="2"]');
    const db0 = await desktopTab0.boundingBox();
    const db2 = await desktopTab2.boundingBox();
    expect(db0 && db2).toBeTruthy();

    await page.mouse.move(db0!.x + db0!.width / 2, db0!.y + db0!.height / 2);
    await page.mouse.down();
    await page.mouse.move(db2!.x + db2!.width / 2, db2!.y + db2!.height / 2, { steps: 10 });
    await page.mouse.up();
    await page.waitForURL(/\/blog/, { timeout: 8000 });
    await expect(page.getByRole("heading", { name: "Blog" })).toBeVisible();

    // Lebar teks dapat berakhir pada pecahan piksel meski animasi sudah selesai.
    await expect.poll(() => desktopTab2.evaluate((tab) => {
      const pill = tab.closest("nav")?.querySelector(".liquid-pill-thumb")?.getBoundingClientRect();
      if (!pill) return Infinity;
      const target = tab.getBoundingClientRect();
      return Math.max(
        Math.abs(pill.left - target.left),
        Math.abs(pill.top - target.top),
        Math.abs(pill.width - target.width),
        Math.abs(pill.height - target.height),
      );
    })).toBeLessThan(0.01);

    // Kembali ke Beranda dalam viewport mobile agar Tab Bar terukur sejak awal render
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("#main-content")).toBeVisible();
    await page.waitForTimeout(300);

    // 2. Mobile: cubit vertikal ke atas pada Tab Bar (menjaga volume, tidak pindah rute)
    const tabBar = page.locator('nav[aria-label="Navigasi utama"] .floating-tabbar');
    await expect(tabBar.locator("span[data-lifted]")).toBeAttached();
    const tab0 = page.locator('nav[aria-label="Navigasi utama"] [data-tab-index="0"]');
    const tab1 = page.locator('nav[aria-label="Navigasi utama"] [data-tab-index="1"]');
    const b0 = await tab0.boundingBox();
    const b1 = await tab1.boundingBox();
    expect(b0 && b1).toBeTruthy();

    await page.mouse.move(b0!.x + b0!.width / 2, b0!.y + b0!.height / 2);
    await page.mouse.down();
    await page.mouse.move(b0!.x + b0!.width / 2, b0!.y - 54, { steps: 8 });
    await expect(tabBar).toHaveAttribute("data-pinching", "true");
    await page.mouse.up();
    await expect(page).toHaveURL(/\/$/);
    await page.waitForTimeout(220);

    // 2b. Mobile: geser horizontal pada Tab Bar berpindah dari Beranda -> Galeri
    const lens = tabBar.locator('[aria-hidden="true"][style*="clip-path"]');
    await expect(lens).toHaveCount(0);
    await page.mouse.move(b0!.x + b0!.width / 2, b0!.y + b0!.height / 2);
    await page.mouse.down();
    await page.mouse.move(b1!.x + b1!.width / 2, b1!.y + b1!.height / 2, { steps: 10 });
    await expect(tabBar).toHaveAttribute("data-lifted", "true");
    await expect(lens).toHaveCount(1);
    await page.mouse.up();
    await page.waitForURL(/\/galeri/, { timeout: 8000 });
    await expect(page.getByRole("heading", { name: "Galeri" })).toBeVisible();
    await expect(lens).toHaveCount(0);
    await page.waitForTimeout(350);

    // 3. Tarik ke bawah pada Kapsul Atas membuka Quick Panel
    const island = page.locator("header[data-dynamic-island]");
    const expandBtn = island.locator('button[aria-haspopup="dialog"]').first();
    await expect(expandBtn).toBeVisible();
    const iBox = await expandBtn.boundingBox();
    expect(iBox).not.toBeNull();
    const startX = iBox!.x + iBox!.width / 2;
    const startY = iBox!.y + iBox!.height / 2;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(startX, startY + 56, { steps: 10 });
    await page.mouse.up();
    await expect(island).toHaveAttribute("data-island-view", "expandedRoute");

    // 4. Mobile /buat: geser horizontal melintasi kategori (Kegiatan -> Prestasi)
    await page.goto("/buat", { waitUntil: "networkidle" });
    await expect(page.locator("#category-label")).toBeVisible();
    await page.waitForTimeout(250);
    const catTrack = page.locator('[role="radiogroup"][aria-labelledby="category-label"]');
    await expect(catTrack.locator("span[data-lifted]")).toBeAttached();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(250);
    const cat0 = catTrack.locator('[data-liquid-pill-index="0"]');
    const cat2 = catTrack.locator('[data-liquid-pill-index="2"]');
    const c0 = await cat0.boundingBox();
    const c2 = await cat2.boundingBox();
    expect(c0 && c2).toBeTruthy();

    await page.mouse.move(c0!.x + c0!.width / 2, c0!.y + c0!.height / 2);
    await page.mouse.down();
    await page.mouse.move(c2!.x + c2!.width / 2, c2!.y + c2!.height / 2, { steps: 10 });
    await expect(catTrack).toHaveAttribute("data-lifted", "true");
    await page.mouse.up();
    await expect(cat2).toHaveAttribute("aria-checked", "true");

    // 4b. Mobile /buat: geser Switch "Izinkan komentar" dari aktif (kanan) ke mati (kiri)
    const commentSwitch = page.getByRole("switch", { name: "Izinkan komentar" });
    await commentSwitch.scrollIntoViewIfNeeded();
    await expect(commentSwitch).toHaveAttribute("aria-checked", "true");
    const sBox = await commentSwitch.boundingBox();
    expect(sBox).not.toBeNull();
    await page.mouse.move(sBox!.x + sBox!.width - 8, sBox!.y + sBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(sBox!.x + 6, sBox!.y + sBox!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(commentSwitch).toHaveAttribute("aria-checked", "false");

    // 5. Kilas Balik: geser grafik 12 bulan & gestur Story Deck (geser kiri -> lanjut, tarik bawah -> tutup)
    await page.goto("/kilas-balik", { waitUntil: "networkidle" });
    await page.waitForTimeout(250);
    const bar0 = page.locator('[data-month-bar="0"]');
    const bar5 = page.locator('[data-month-bar="5"]');
    await bar0.scrollIntoViewIfNeeded();
    const mb0 = await bar0.boundingBox();
    const mb5 = await bar5.boundingBox();
    expect(mb0 && mb5).toBeTruthy();
    await page.mouse.move(mb0!.x + mb0!.width / 2, mb0!.y + mb0!.height / 2);
    await page.mouse.down();
    await page.mouse.move(mb5!.x + mb5!.width / 2, mb5!.y + mb5!.height / 2, { steps: 8 });
    await page.mouse.up();
    await expect(bar5).toHaveAttribute("aria-pressed", "true");

    const deckButton = page.getByRole("button", { name: /Putar Mode Story/i });
    await deckButton.scrollIntoViewIfNeeded();
    await deckButton.click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("1 /")).toBeVisible();
    const stage = dialog.locator("[data-liquid-interactive]").first();
    const stBox = await stage.boundingBox();
    expect(stBox).not.toBeNull();
    // Geser kiri untuk masuk ke bab 2
    await page.mouse.move(stBox!.x + stBox!.width * 0.78, stBox!.y + stBox!.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(stBox!.x + stBox!.width * 0.22, stBox!.y + stBox!.height * 0.5, {
      steps: 10,
    });
    await page.mouse.up();
    await expect(dialog.getByText("2 /")).toBeVisible();
    // Tarik ke bawah untuk menutup dek Story
    await page.mouse.move(stBox!.x + stBox!.width * 0.5, stBox!.y + stBox!.height * 0.35);
    await page.mouse.down();
    await page.mouse.move(stBox!.x + stBox!.width * 0.5, stBox!.y + stBox!.height * 0.72, {
      steps: 10,
    });
    await page.mouse.up();
    await expect(dialog).toHaveCount(0);
  });
});

test.describe("WCAG 2.2 AA accessibility audit (Light & Dark)", () => {
  for (const mode of ["light", "dark"] as const) {
    for (const route of A11Y_ROUTES) {
      test(`${route} (${mode}) bebas pelanggaran aksesibilitas critical/serious`, async ({
        page,
      }) => {
        await page.emulateMedia({ colorScheme: mode });
        await page.addInitScript((targetMode) => {
          window.localStorage.setItem("theme", targetMode);
          document.documentElement.classList.toggle("dark", targetMode === "dark");
          document.documentElement.dataset.theme = targetMode;
        }, mode);

        await page.goto(route, { waitUntil: "networkidle" });
        await expect(page.locator("#main-content")).toBeVisible();

        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();

        const severe = results.violations.filter(
          (violation) =>
            violation.impact === "critical" || violation.impact === "serious",
        );

        expect(
          severe.map((v) => ({
            id: v.id,
            impact: v.impact,
            help: v.help,
            nodes: v.nodes.slice(0, 3).map((n) => n.target),
          })),
          `Pelanggaran a11y critical/serious di ${route} (${mode})`,
        ).toEqual([]);
      });
    }
  }
});

test("halaman lama tidak memutar animasi masuknya lagi saat navigasi dimulai", async ({ page }) => {
  await page.goto("/galeri", { waitUntil: "networkidle" });
  const current = page.locator('.route-motion[data-route-path="/galeri"]');
  await expect(current).toHaveAttribute("data-motion", "initial");

  // Tahan jawaban halaman tujuan supaya masa tunggunya bisa diperiksa.
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(/\/pin\/g1/, async (route) => {
    await held;
    await route.continue();
  });
  await page.locator('.masonry a[href="/pin/g1"]').click();
  await page.waitForTimeout(300);
  await expect(current).toHaveAttribute("data-motion", "initial");
  release();
  await expect(page).toHaveURL(/\/pin\/g1$/);
});

test.describe("Halaman Pin", () => {
  test("panah melewati foto terakhir membuka Pin berikutnya, dan Kembali langsung ke Galeri", async ({
    page,
  }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    await page.locator('.masonry a[href="/pin/g1"]').click();
    await expect(page).toHaveURL(/\/pin\/g1$/);

    const photos = page.getByRole("button", { name: /^Foto \d+ dari \d+$/ });
    await expect(photos.first()).toHaveAttribute("aria-current", "true");
    const total = await photos.count();
    expect(total).toBeGreaterThan(1);
    const next = await page.getByRole("link", { name: /^Berikutnya/ }).getAttribute("href");

    for (let index = 1; index < total; index += 1) {
      await page.keyboard.press("ArrowRight");
      await expect(photos.nth(index)).toHaveAttribute("aria-current", "true");
    }
    await expect(page).toHaveURL(/\/pin\/g1$/);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(new RegExp(`${next}$`));

    await page.goBack();
    await expect(page).toHaveURL(/\/galeri$/);
  });

  test("kartu Berikutnya terlihat di layar pertama ponsel dan langsung membuka Pin itu", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/pin/g1", { waitUntil: "networkidle" });
    const card = page.getByRole("link", { name: /^Berikutnya/ });
    await expect(card).toBeInViewport({ ratio: 1 });
    const next = await card.getAttribute("href");
    await card.click();
    await expect(page).toHaveURL(new RegExp(`${next}$`));
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  });

  test("Pin yang tidak ada menjawab 404", async ({ page }) => {
    const response = await page.goto("/pin/tidak-ada");
    expect(response?.status()).toBe(404);
  });
});

test.describe("Pemuatan awal galeri", () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });

  test("kartu lanjutan tetap terlihat tanpa animasi gulir", async ({ page }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const cards = page.locator(".masonry > *");
    await expect(cards.nth(6)).toBeAttached();
    await cards.last().scrollIntoViewIfNeeded();
    await expect(cards.last()).toBeInViewport();
    const moving = await cards.evaluateAll((items) =>
      items.slice(6).filter((item) => getComputedStyle(item).animationName !== "none").length,
    );
    expect(moving).toBe(0);
  });

  test("tujuan pin baru dimuat setelah fokus keyboard atau arah kursor", async ({ page }) => {
    const prefetched = new Set<string>();
    page.on("request", (request) => {
      // Isi penuh (`prepareFully`) diminta sebagai data halaman biasa.
      if (request.headers().rsc) prefetched.add(new URL(request.url()).pathname);
    });
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const cards = page.locator('.masonry a[href^="/pin/"]');
    const first = await cards.first().getAttribute("href");
    const second = await cards.nth(1).getAttribute("href");
    expect([...prefetched]).toEqual([]);

    await page.keyboard.press("Tab");
    await cards.first().focus();
    await expect.poll(() => [...prefetched]).toEqual([first]);
    await cards.nth(1).hover();
    await expect.poll(() => [...prefetched]).toEqual([first, second]);
  });
});

test.describe("Filter galeri pada layar sentuh", () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    hasTouch: true,
    isMobile: true,
    reducedMotion: "no-preference",
  });

  for (const dpr of [2, 2.75, 3]) {
    test.describe(`Resolusi gambar DPR ${dpr}`, () => {
      test.use({ deviceScaleFactor: dpr });

      test("avatar dan kedua kepadatan galeri memakai ukuran yang sesuai", async ({ page }) => {
        // Data demo memakai gradien. Uji pemilihan peramban dengan lebar dari konfigurasi proyek.
        await page.route("**/fixture-*.jpg?*", (route) => route.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"/>',
        }));
        await page.goto("/galeri", { waitUntil: "networkidle" });
        const cards = page.locator(".masonry .motion-card");
        await expect(page.getByRole("group", { name: "Mode tampilan galeri" })
          .locator(".liquid-pill-thumb")).toBeVisible();
        const count = await cards.count();
        for (const mode of ["comfortable", "compact", "avatar"] as const) {
          if (mode === "compact") {
            await page.getByRole("button", { name: "Tampilan grid padat" }).tap();
          }
          const avatar = mode === "avatar";
          const sizes = avatar
            ? responsiveImageSizes("56px", false)
            : responsiveImageSizes(masonryImageSizes(mode, count), true);
          const srcset = nextConfig.images?.imageSizes
            ?.map((w) => `/fixture-${mode}.jpg?w=${w} ${w}w`).join(", ");
          const result = await cards.first().evaluate(async (element, attrs) => {
            const image = new Image();
            image.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
            if (attrs.avatar) {
              image.style.width = "48px";
              image.loading = "lazy";
            }
            // sizes="auto" dapat mengganti kandidat setelah lebar elemen terukur.
            await new Promise<void>((resolve, reject) => {
              image.onload = () => resolve();
              image.onerror = () => reject(new Error(`Gagal memuat ${image.currentSrc}`));
              image.sizes = attrs.sizes;
              image.srcset = attrs.srcset ?? "";
              element.append(image);
            });
            const selected = Number(new URL(image.currentSrc).searchParams.get("w"));
            const needed = image.offsetWidth * window.devicePixelRatio;
            image.remove();
            return { selected, needed };
          }, { avatar, sizes, srcset });
          expect(result.selected, mode).toBeGreaterThanOrEqual(result.needed);
          expect(result.selected, mode).toBeLessThanOrEqual(result.needed * 1.25);
        }
      });
    });
  }

  test("penanda pengumuman tetap terlihat setelah denyut berhenti", async ({ page }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const notice = page.getByRole("button", { name: /^Pengumuman baru/ });
    await expect(notice).toBeVisible();
    await expect.poll(() =>
      notice.evaluate((el) => el.getAnimations({ subtree: true }).filter(
        (animation) => animation.playState === "running",
      ).length),
    ).toBe(0);
    await expect(notice).toBeVisible();
  });

  test("kontrol sejajar dan pil mengikuti pilihan tanpa lensa saat gerak dikurangi", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const aspect = page.getByRole("group", { name: "Filter bentuk media" });
    const layout = page.getByRole("group", { name: "Mode tampilan galeri" });
    const row = await aspect.boundingBox();
    const mode = await layout.boundingBox();
    expect(row?.height).toBe(44);
    expect(mode?.height).toBe(row?.height);
    expect(mode?.y).toBe(row?.y);
    const compact = layout.getByRole("button", { name: "Tampilan grid padat" });
    await compact.tap();
    await expect(compact).toHaveAttribute("aria-pressed", "true");
    const pill = layout.locator(".liquid-pill-thumb");
    await expect(pill).toHaveAttribute("data-lifted", "false");
    await expect.poll(() => pill.boundingBox()).toEqual(await compact.boundingBox());
  });

  test("kategori terpilih langsung terlihat walau letaknya di ujung rel", async ({ page }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const rail = page.getByRole("navigation", { name: "Filter kategori" });
    const last = rail.getByRole("link").last();
    await expect(last).not.toBeInViewport({ ratio: 1 });
    await page.goto((await last.getAttribute("href"))!, { waitUntil: "networkidle" });
    await expect(rail.locator('[aria-current="page"]')).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test("pilihan di halaman Anggota punya ruang untuk labelnya", async ({ page }) => {
    await page.goto("/anggota", { waitUntil: "networkidle" });
    const overflow = await page.getByRole("radio").evaluateAll((options) =>
      options
        .filter((option) => option.scrollWidth > option.clientWidth)
        .map((option) => option.textContent),
    );
    expect(overflow).toEqual([]);
  });

  test("pencarian dan bentuk bertahan setelah muat ulang dan kembali", async ({ page }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const search = page.getByRole("searchbox");
    const cards = page.locator('main a[href^="/pin/"]');
    const slide = page.getByRole("button", { name: "Slide", exact: true });
    await search.fill("Lokakarya");
    await slide.tap();
    await expect(page).toHaveURL((url) =>
      url.searchParams.get("q") === "Lokakarya" &&
      url.searchParams.get("aspect") === "carousel",
    );
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("href", "/pin/g4");
    await page.reload();
    await expect(search).toHaveValue("Lokakarya");
    await expect(slide).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Hapus pencarian" }).tap();
    await expect(cards).toHaveCount(2);
    await page.goBack();
    await expect(search).toHaveValue("Lokakarya");
    await expect(cards).toHaveCount(1);
    await page.getByRole("button", { name: "Atur ulang filter" }).tap();
    await expect(page).toHaveURL(/\/galeri$/);
    await expect(search).toHaveValue("");
    await expect(cards).toHaveCount(9);
  });

  test("ketukan kategori membawa kata kunci terbaru dan dapat dibatalkan", async ({ page }) => {
    await page.goto("/galeri", { waitUntil: "networkidle" });
    const search = page.getByRole("searchbox");
    const category = page.getByRole("link", { name: "Kegiatan", exact: true });
    await search.fill("Pertemuan");
    await category.tap();
    await expect(page).toHaveURL((url) =>
      url.searchParams.get("q") === "Pertemuan" &&
      url.searchParams.get("category") === "Kegiatan",
    );
    const cards = page.locator('main a[href^="/pin/"]');
    await expect(cards).toHaveCount(1);
    await expect(cards.first()).toHaveAttribute("href", "/pin/g1");
    await category.tap();
    await expect(page).toHaveURL(/\/galeri\?q=Pertemuan$/);
    await search.fill("Lokakarya");
    await page.goBack();
    await expect(search).toHaveValue("Pertemuan");
    await expect(page).toHaveURL(/category=Kegiatan/);
    await expect(cards.first()).toHaveAttribute("href", "/pin/g1");
  });
});

test.describe("Grafis adaptif", () => {
  test.use({ viewport: { width: 1280, height: 800 }, reducedMotion: "no-preference" });

  test("mode hemat melewati WebGL dan menjaga navigasi galeri serta kartu QR", async ({ page }) => {
    await page.addInitScript(() => {
      localStorage.setItem("openweb.spatialMode", "eco");
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(fn, canvas, args) {
          if (args[0] === "webgl2") sessionStorage.setItem("webgl-attempt", "1");
          return Reflect.apply(fn, canvas, args);
        },
      });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-render-quality", "lite");
    await expect(page.locator("canvas[data-liquid-backdrop], [data-site-hero] canvas")).toHaveCount(0);

    await page.goto("/galeri?view=3d", { waitUntil: "networkidle" });
    const stage = page.getByRole("region", { name: "Galeri Spasial 3D" });
    await expect(stage.locator("canvas")).toHaveCount(0);
    await expect(stage.getByText(/01 \//)).toBeVisible();
    await stage.press("ArrowRight");
    await expect(stage.getByText(/02 \//)).toBeVisible();
    const pin = stage.getByRole("link", { name: "Buka Pin", exact: true });
    await expect(pin).toHaveAttribute("href", "/pin/g2");
    await stage.getByRole("button", { name: "Kartu sebelumnya" }).click();
    await expect(pin).toHaveAttribute("href", "/pin/g1");

    await page.goto("/anggota", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Buku Angkatan" }).click();
    await page.getByRole("button", { name: /Kartu ID/i }).first().click();
    const card = page.locator("dialog[open]").last();
    await card.getByRole("button", { name: "Tampilkan QR" }).click();
    await expect(card.getByRole("img", { name: /Kode QR profil/ })).toBeVisible();
    await expect(card.getByRole("button", { name: "Reset sudut kartu 3D" })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("webgl-attempt"))).toBeNull();
  });

  test("penolakan konteks grafis tidak memicu percobaan ulang atau mengubah preferensi", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });
    await page.addInitScript(() => {
      HTMLCanvasElement.prototype.getContext = new Proxy(HTMLCanvasElement.prototype.getContext, {
        apply(fn, canvas, args) {
          if (args[0] !== "webgl2") return Reflect.apply(fn, canvas, args);
          const attempts = Number(sessionStorage.getItem("attempts")) + 1;
          sessionStorage.setItem("attempts", String(attempts));
          return null;
        },
      });
    });
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.locator("html")).toHaveAttribute("data-render-quality", "lite");
    await expect(page.locator("[data-site-hero]")).toBeVisible();
    await expect(page.locator("[data-site-hero] canvas, canvas[data-liquid-backdrop]")).toHaveCount(0);
    await expect(page.locator("header[data-dynamic-island] .crystal-glass").first())
      .toHaveCSS("backdrop-filter", "none");
    expect(await page.evaluate(() => sessionStorage.getItem("attempts"))).toBe("1");
    expect(await page.evaluate(() => localStorage.getItem("openweb.spatialMode"))).toBeNull();
    expect(errors).toEqual([]);
  });

  test("kehilangan konteks saat melihat galeri mempertahankan kartu aktif", async ({ page }) => {
    await page.goto("/galeri?view=3d", { waitUntil: "networkidle" });
    const stage = page.getByRole("region", { name: "Galeri Spasial 3D" });
    await stage.press("ArrowRight");
    const pin = stage.getByRole("link", { name: "Buka Pin", exact: true });
    await expect(pin).toHaveAttribute("href", "/pin/g2");
    const canvas = stage.locator("canvas");
    await expect(canvas).toHaveCSS("opacity", "1");
    await canvas.dispatchEvent("webglcontextlost", { cancelable: true });
    await expect(page.locator("html")).toHaveAttribute("data-render-quality", "lite");
    await expect(canvas).toHaveCount(0);
    await expect(stage.getByRole("link", { name: /Buka Makan bersama/ }))
      .toHaveAttribute("href", "/pin/g2");
    await stage.press("ArrowLeft");
    await expect(pin).toHaveAttribute("href", "/pin/g1");
  });
});

test.describe("Pengalaman Full 3D (Galeri Spasial, Kartu ID 3D, Medali & Kristal)", () => {
  test("mode Galeri Spasial 3D di /galeri aktif, responsif keyboard, dan bebas error", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/galeri", { waitUntil: "networkidle" });

    const btn3d = page.getByRole("button", { name: "Tampilan Galeri Spasial 3D" });
    await expect(btn3d).toBeVisible();
    await btn3d.click();

    const stage = page.locator('[aria-label="Galeri Spasial 3D"]');
    await expect(stage).toBeVisible();
    await expect(stage.getByText(/01 \//)).toBeVisible();

    await stage.focus();
    await page.keyboard.press("ArrowRight");
    await expect(stage.getByText(/02 \//)).toBeVisible();

    const gridBtn = page.getByRole("button", { name: "Tampilan grid nyaman" });
    await gridBtn.click();
    await expect(stage).toHaveCount(0);

    expect(pageErrors, "Page errors mode Galeri 3D").toEqual([]);
    expect(consoleErrors, "Console errors mode Galeri 3D").toEqual([]);
  });

  test("Kartu ID Digital 3D di /anggota terbuka, dapat dibalik ke QR, dan bebas error", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    await page.goto("/anggota", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: "Buku Angkatan" }).click();

    const trigger = page.getByRole("button", { name: /Kartu ID/i }).first();
    await expect(trigger).toBeVisible();
    await trigger.click();

    const dialog = page.locator("dialog[open]").last();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText("Kartu ID Digital 3D")).toBeVisible();
    await expect(dialog.getByText("Identitas · 360°")).toBeVisible();

    await dialog.getByRole("button", { name: "Tampilkan QR" }).click();
    await expect(dialog.getByRole("button", { name: "Lihat Depan" })).toBeVisible();

    expect(pageErrors, "Page errors Kartu ID 3D").toEqual([]);
    expect(consoleErrors, "Console errors Kartu ID 3D").toEqual([]);
  });

  test("preferensi 4D di /profil (Tampilan Kaca + Ruang 3D/4D) aktif live & bertahan saat reload", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.goto("/profil", { waitUntil: "networkidle" });
    const slider = page.getByRole("slider", {
      name: "Kejernihan Tampilan Liquid Glass",
    });
    await expect(slider).toBeVisible();
    await slider.focus();
    await page.keyboard.press("End");
    await expect(page.getByText("Pekat").first()).toBeVisible();

    const spatialSwitch = page.getByRole("switch", { name: /Tampilan Spasial/i });
    await expect(spatialSwitch).toBeVisible();
    await spatialSwitch.click();

    const attrs = await page.evaluate(() => ({
      glassLook: document.documentElement.dataset.glassLook,
      spatial: document.documentElement.dataset.spatial,
    }));
    expect(attrs.glassLook).toBe("100");
    expect(attrs.spatial).toBe("eco");

    await page.reload({ waitUntil: "networkidle" });
    const afterReload = await page.evaluate(() => ({
      glassLook: document.documentElement.dataset.glassLook,
      spatial: document.documentElement.dataset.spatial,
    }));
    expect(afterReload.glassLook).toBe("100");
    expect(afterReload.spatial).toBe("eco");

    expect(pageErrors, "Page errors preferensi 4D").toEqual([]);
    expect(consoleErrors, "Console errors preferensi 4D").toEqual([]);
  });

  test("Tab Bar mobile tetap konsisten saat scroll", async ({ page }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    // Mobile Tab Bar selalu konsisten (ikon + label tetap utuh & tinggi 1:1 saat scroll turun/naik)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const nav = page.locator('nav[aria-label="Navigasi utama"]');
    await expect(nav).toBeVisible();
    const measureTabBar = () =>
      page.evaluate(() => {
        const root = document.querySelector('nav[aria-label="Navigasi utama"]');
        const bar = root?.querySelector(".floating-tabbar")?.getBoundingClientRect();
        const fabBox = root?.querySelector("[data-tab-fab]")?.getBoundingClientRect();
        const labels = [...(root?.querySelectorAll("[data-tab-index] span") ?? [])].map((el) => {
          const rect = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          return { text: el.textContent?.trim() ?? "", height: rect.height, opacity: Number(style.opacity) };
        });
        return {
          barH: bar ? Math.round(bar.height) : 0,
          barW: bar ? Math.round(bar.width) : 0,
          fabH: fabBox ? Math.round(fabBox.height) : 0,
          labels,
        };
      });

    const atTop = await measureTabBar();
    expect(atTop.barH).toBe(56);
    expect(atTop.fabH).toBe(44);
    expect(atTop.labels.every((l) => l.height > 8 && l.opacity === 1)).toBe(true);

    await page.evaluate(() => window.scrollTo(0, 480));
    await page.waitForTimeout(300);
    const scrolledDown = await measureTabBar();
    expect(scrolledDown.barH).toBe(atTop.barH);
    expect(scrolledDown.barW).toBe(atTop.barW);
    expect(scrolledDown.fabH).toBe(atTop.fabH);
    expect(scrolledDown.labels).toEqual(atTop.labels);

    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);
    const scrolledUp = await measureTabBar();
    expect(scrolledUp).toEqual(atTop);

    expect(pageErrors, "Page errors Tab Bar").toEqual([]);
    expect(consoleErrors, "Console errors Tab Bar").toEqual([]);
  });

  test("Panggung Pesan Anonim 3D aktif di Beranda & /pesan (tanpa cacing latar) dan responsif navigasi", async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto("/", { waitUntil: "networkidle" });

    // Fase cahaya dipasang oleh MotionProvider setelah hidrasi.
    await expect(page.locator("html")).toHaveAttribute("data-day-phase", /^(dawn|day|golden|night)$/);
    await expect(page.locator("canvas.-z-10:not([data-liquid-backdrop])")).toHaveCount(0);

    const homeDeck = page.locator('#pesan [aria-label="Panggung Pesan Anonim 3D"]');
    await expect(homeDeck).toBeVisible();
    await expect(page.locator("#pesan").getByText(/01 \//)).toBeVisible();

    // Uji Balik Kartu 180° (sisi depan -> sisi belakang -> kembali ke depan)
    const activeCard = page.locator('#pesan [data-deck-active="true"] [data-message-flip-card]');
    await activeCard.locator("[data-flip-trigger]").click();
    await expect(activeCard).toHaveAttribute("data-flipped", "true");
    await expect(activeCard.getByText("Kartu Pesan")).toBeVisible();
    await activeCard.locator("[data-flip-back-trigger]").click();
    await expect(activeCard).toHaveAttribute("data-flipped", "false");

    await page.locator('#pesan button[aria-label="Kartu berikutnya"]').click();
    await expect(page.locator("#pesan").getByText(/02 \//)).toBeVisible();

    // Halaman /pesan: default Panggung aktif dan dapat beralih ke mode Papan
    await page.goto("/pesan", { waitUntil: "networkidle" });
    await expect(page.locator('[aria-label="Panggung Pesan Anonim 3D"]')).toBeVisible();
    await expect(page.getByRole("button", { name: "Panggung" })).toBeVisible();

    await page.getByRole("button", { name: "Papan" }).click();
    await expect(page.locator('[aria-label="Panggung Pesan Anonim 3D"]')).toHaveCount(0);

    // Mobile 390×844: panah navigasi pindah ke bilah bawah (tidak tumpang tindih dengan kartu)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/", { waitUntil: "networkidle" });
    const mobileNextBtn = page.locator('#pesan button[aria-label="Kartu berikutnya"]');
    const mobileActiveCard = page.locator('#pesan [data-deck-active="true"] [data-message-flip-card]');
    await expect(mobileNextBtn).toBeVisible();
    const [btnBox, cardBox] = await Promise.all([
      mobileNextBtn.boundingBox(),
      mobileActiveCard.boundingBox(),
    ]);
    expect(btnBox && cardBox).toBeTruthy();
    expect(btnBox!.y).toBeGreaterThanOrEqual(cardBox!.y + cardBox!.height - 2);
    await mobileNextBtn.click();
    await expect(page.locator("#pesan").getByText(/02 \//)).toBeVisible();

    expect(pageErrors, "Page errors Pesan Anonim 3D").toEqual([]);
    expect(consoleErrors, "Console errors Pesan Anonim 3D").toEqual([]);
  });
});
