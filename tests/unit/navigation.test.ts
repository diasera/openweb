import { describe, expect, it } from "vitest";
import { getRouteMotion } from "@/components/motion/route-motion";
import { DEMO_SETTINGS } from "@/lib/data/demo/content";
import {
  DEFAULT_APP_TAB_SLOT,
  getActiveAppTabIndex,
  getAppQuickLinks,
  getAppTabs,
  getAppTabSlotOptions,
  getTopLevelAppTabIndex,
  isAppPathActive,
  normalizeAppTabSlot,
  resolveAppChrome,
} from "@/lib/navigation/app-routes";
import {
  normalizeSiteSettings,
  parseSiteSectionFormData,
  toSiteSectionUpdate,
  type SiteSettingsSection,
} from "@/lib/site-config";

const context = { siteName: "Ruang Bersama", memberLabel: "Siswa" };

describe("tab ke-4 pilihan admin", () => {
  it("menyusun Beranda, Galeri, tujuan pilihan, lalu Profil", () => {
    expect(getAppTabs("agenda").map((tab) => tab.href)).toEqual([
      "/",
      "/galeri",
      "/agenda",
      "/profil",
    ]);
  });

  it("memakai label anggota situs dan label Profil/Admin", () => {
    const tabs = getAppTabs("anggota", { memberLabel: "Siswa", profileLabel: "Admin" });
    expect(tabs.map((tab) => tab.label)).toEqual(["Beranda", "Galeri", "Siswa", "Admin"]);
  });

  it("menawarkan empat tujuan berurutan untuk dipilih admin", () => {
    const options = getAppTabSlotOptions({ memberLabel: "Siswa" });
    expect(options.map((option) => [option.id, option.label])).toEqual([
      ["blog", "Blog"],
      ["agenda", "Agenda"],
      ["album", "Album"],
      ["anggota", "Siswa"],
    ]);
  });

  it("nilai tak dikenal kembali ke Blog", () => {
    expect(normalizeAppTabSlot("tersimpan")).toBe("blog");
    expect(normalizeAppTabSlot(undefined)).toBe(DEFAULT_APP_TAB_SLOT);
    expect(normalizeAppTabSlot("album")).toBe("album");
  });

  it("menandai tab aktif termasuk halaman anaknya", () => {
    const albumTabs = getAppTabs("album");
    expect(getActiveAppTabIndex("/album/wisuda", albumTabs)).toBe(2);
    expect(getActiveAppTabIndex("/blog/kabar", albumTabs)).toBe(-1);
    expect(getActiveAppTabIndex("/blog/kabar", getAppTabs("blog"))).toBe(2);
    expect(getActiveAppTabIndex("/profil/setting", albumTabs)).toBe(3);
  });

  it("hanya halaman akar tab yang menjadi level teratas", () => {
    const tabs = getAppTabs("agenda");
    expect(getTopLevelAppTabIndex("/agenda/", tabs)).toBe(2);
    expect(getTopLevelAppTabIndex("/blog", tabs)).toBe(-1);
  });
});

describe("kapsul atas mengikuti tab pilihan", () => {
  it("tujuan yang dipilih tampil sebagai judul tab tanpa tombol kembali", () => {
    expect(resolveAppChrome("/agenda", { ...context, tabSlot: "agenda" }).island).toEqual({
      variant: "title",
      title: "Agenda",
    });
  });

  it("tujuan yang tidak dipilih kembali ke Beranda", () => {
    expect(resolveAppChrome("/blog", { ...context, tabSlot: "agenda" }).island).toEqual({
      variant: "sub",
      title: "Blog",
      backHref: "/",
    });
  });

  it("judul tab anggota memakai label situs", () => {
    expect(resolveAppChrome("/anggota", { ...context, tabSlot: "anggota" }).island).toEqual({
      variant: "title",
      title: "Siswa",
    });
  });
});

describe("arah transisi mengikuti tab pilihan", () => {
  it("pindah antar-tab memakai gerak tab", () => {
    const tabs = getAppTabs("agenda");
    expect(getRouteMotion("/", "/agenda", tabs)).toBe("tab-forward");
    expect(getRouteMotion("/profil", "/agenda", tabs)).toBe("tab-back");
  });

  it("tujuan di luar bilah didorong dari Beranda", () => {
    const tabs = getAppTabs("agenda");
    expect(getRouteMotion("/", "/blog", tabs)).toBe("forward");
    expect(getRouteMotion("/blog", "/", tabs)).toBe("back");
  });
});

describe("panel cepat", () => {
  it("berisi semua tujuan yang tidak ada di bilah tab", () => {
    const links = getAppQuickLinks("blog", { memberLabel: "Siswa" });
    expect(links.map((link) => link.href)).toEqual([
      "/agenda",
      "/album",
      "/anggota",
      "/pesan",
      "/kilas-balik",
      "/notifikasi",
      "/tentang",
      "/privasi",
    ]);
    expect(links.find((link) => link.href === "/anggota")?.label).toBe("Siswa");
  });

  it("tujuan yang menjadi tab tidak diulang di panel", () => {
    const hrefs = getAppQuickLinks("anggota").map((link) => link.href);
    expect(hrefs).toContain("/blog");
    expect(hrefs).not.toContain("/anggota");
  });

  it("menandai ubin aktif termasuk halaman turunannya", () => {
    expect(isAppPathActive("/album/wisuda", "/album")).toBe(true);
    expect(isAppPathActive("/pesan/", "/pesan")).toBe(true);
    expect(isAppPathActive("/albums", "/album")).toBe(false);
    expect(isAppPathActive("/anggota/budi", "/anggota", false)).toBe(false);
    expect(isAppPathActive("/galeri", "/")).toBe(false);
  });
});

function identityForm(navTab: string) {
  const form = new FormData();
  const fields: Record<string, string> = {
    site_name: "Ruang Bersama",
    site_alternate_name: "",
    site_type: "community",
    locale: "id-ID",
    tagline: "",
    description: "",
    member_label_singular: "anggota",
    member_label_plural: "anggota",
    member_identifier_label: "Nomor identitas",
    member_core_group_label: "Pengurus",
    theme_preset: "",
    primary_hex: "#2563eb",
    accent_hex: "#f97316",
    nav_tab: navTab,
  };
  for (const [key, value] of Object.entries(fields)) form.set(key, value);
  return form;
}

describe("setting tab ke-4", () => {
  it("baris lama tanpa kolom memakai Blog", () => {
    const legacy: Partial<typeof DEMO_SETTINGS> = { ...DEMO_SETTINGS };
    delete legacy.nav_tab;
    expect(normalizeSiteSettings(legacy as typeof DEMO_SETTINGS).nav_tab).toBe("blog");
  });

  it("nilai rusak di database dinormalkan ke Blog", () => {
    const broken = { ...DEMO_SETTINGS, nav_tab: "tersimpan" } as unknown as typeof DEMO_SETTINGS;
    expect(normalizeSiteSettings(broken).nav_tab).toBe("blog");
  });

  it("form identitas menyimpan tujuan yang valid", () => {
    const parsed = parseSiteSectionFormData("identity", identityForm("agenda"));
    expect(parsed.success).toBe(true);
    if (!parsed.success) return;
    expect(toSiteSectionUpdate<SiteSettingsSection>("identity", parsed.data).nav_tab).toBe("agenda");
  });

  it("form identitas menolak tujuan di luar daftar", () => {
    expect(parseSiteSectionFormData("identity", identityForm("tersimpan")).success).toBe(false);
  });
});
