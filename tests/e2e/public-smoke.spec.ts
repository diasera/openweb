import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const PUBLIC_ROUTES = [
  "/",
  "/galeri",
  "/blog",
  "/anggota",
  "/agenda",
  "/pesan",
  "/kilas-balik",
  "/tentang",
  "/tersimpan",
] as const;

const A11Y_ROUTES = [
  "/",
  "/galeri",
  "/blog",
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
      await expect(page.locator("#main-content")).toBeVisible();

      expect(pageErrors, `Uncaught pageerror di ${route}`).toEqual([]);
      expect(consoleErrors, `Console error di ${route}`).toEqual([]);
    });
  }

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
  test("Spotlight terbuka lewat Ctrl+K tanpa menggeser layout <main> dan tertutup dengan Escape", async ({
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
