/**
 * Registry tunggal hubungan route publik. Chrome, tab bar, panel cepat, dan
 * arah motion membaca data yang sama agar judul, parent, serta visibilitas
 * tidak drift. File ini client-safe: tidak mengimpor React, Next server API,
 * atau database.
 */

import type { AppTabSlot } from "@/lib/db/rows";

export type { AppTabSlot };

/** Tujuan yang boleh dipilih admin sebagai tab ke-4 bilah navigasi. */
export const APP_TAB_SLOTS = [
  "blog",
  "agenda",
  "album",
  "anggota",
] as const satisfies readonly AppTabSlot[];

/** Blog adalah tab ke-4 sejak awal; instalasi lama tetap tampil sama. */
export const DEFAULT_APP_TAB_SLOT: AppTabSlot = "blog";

/** Nilai rusak, atau simpanan yang belum mengenal kolomnya, jatuh ke tab bawaan. */
export function normalizeAppTabSlot(value: unknown): AppTabSlot {
  return APP_TAB_SLOTS.find((slot) => slot === value) ?? DEFAULT_APP_TAB_SLOT;
}

export type AppTabId = "home" | "gallery" | AppTabSlot | "profile";

/**
 * Bentuk kerangka pemuatan per jenis halaman (komposisinya di
 * components/ui/skeleton-layouts.tsx). Route publik & admin cukup memilih id.
 */
export type SkeletonLayoutId =
  | "home"
  | "grid"
  | "cards"
  | "people"
  | "list"
  | "board"
  | "article"
  | "pin"
  | "profile"
  | "hub"
  | "form"
  | "page"
  | "auth"
  | "admin-list"
  | "admin-grid"
  | "admin-editor"
  | "admin-form";

const DEFAULT_MEMBER_LABEL = "Anggota";

export interface AppNavigationLabels {
  /** Label jamak anggota milik situs, mis. "Siswa". */
  memberLabel?: string;
  /** "Admin" di halaman admin; bawaannya "Profil". */
  profileLabel?: string;
}

interface AppNavigationContext {
  siteName: string;
  logoUrl?: string | null;
  memberLabel: string;
  tabSlot: AppTabSlot;
}

type RouteTitle =
  | string
  | ((context: Pick<AppNavigationContext, "memberLabel">) => string);

interface AppRouteMotion {
  level: number;
  parent?: string;
  presentation?: boolean;
}

type RouteIslandDefaults =
  | { variant: "main" }
  | { variant: "title"; title: RouteTitle }
  | {
      variant: "sub";
      title: RouteTitle;
      backHref: string;
      close?: boolean;
    };

interface RouteChromeDefaults {
  island: RouteIslandDefaults;
  tabBarVisible: boolean;
  notificationPromptVisible: boolean;
}

interface RouteTabDefaults {
  id: AppTabId;
  label: RouteTitle;
  activeOnChildren: boolean;
}

interface AppRouteDefinition {
  id: string;
  path: string;
  match: "exact" | "children";
  chrome: RouteChromeDefaults;
  motion: AppRouteMotion;
  /** Kerangka yang tampil selama halaman ini dimuat. */
  skeleton: SkeletonLayoutId;
  /**
   * Tab tetap, atau kandidat tab ke-4 bila id-nya ada di APP_TAB_SLOTS.
   * Kandidat yang tidak dipilih memakai chrome bawaannya (halaman anak).
   */
  tab?: RouteTabDefaults;
  /** Label ubin panel cepat untuk tujuan yang tidak pernah menjadi tab. */
  quickLabel?: string;
}

export interface AppTab {
  id: AppTabId;
  href: string;
  label: string;
  activeOnChildren: boolean;
}

export interface AppQuickLink {
  href: string;
  label: string;
}

interface ResolvedAppChrome {
  island:
    | {
        variant: "main";
        siteName: string;
        logoUrl?: string | null;
      }
    | { variant: "title"; title: string }
    | {
        variant: "sub";
        title: string;
        backHref: string;
        close?: boolean;
      };
  tabBarVisible: boolean;
  notificationPromptVisible: boolean;
}

/**
 * Urutan exact harus mendahului matcher child dengan base path yang sama.
 * Urutan kandidat tab ke-4 dan tujuan ber-`quickLabel` juga menjadi urutan
 * ubin panel cepat.
 */
const APP_ROUTE_REGISTRY: readonly AppRouteDefinition[] = [
  {
    id: "home",
    path: "/",
    match: "exact",
    chrome: {
      island: { variant: "main" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 0 },
    skeleton: "home",
    tab: { id: "home", label: "Beranda", activeOnChildren: false },
  },
  {
    id: "gallery",
    path: "/galeri",
    match: "exact",
    chrome: {
      island: { variant: "title", title: "Galeri" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 0 },
    skeleton: "grid",
    tab: { id: "gallery", label: "Galeri", activeOnChildren: true },
  },
  {
    id: "profile",
    path: "/profil",
    match: "exact",
    chrome: {
      island: { variant: "title", title: "Profil" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 0 },
    skeleton: "hub",
    tab: { id: "profile", label: "Profil", activeOnChildren: true },
  },
  {
    id: "create",
    path: "/buat",
    match: "exact",
    chrome: {
      island: {
        variant: "sub",
        title: "Buat Pin",
        backHref: "/",
        close: true,
      },
      tabBarVisible: false,
      notificationPromptVisible: false,
    },
    motion: { level: 1, parent: "/", presentation: true },
    skeleton: "form",
  },
  {
    id: "blog",
    path: "/blog",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Blog", backHref: "/" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/" },
    skeleton: "list",
    tab: { id: "blog", label: "Blog", activeOnChildren: true },
  },
  {
    id: "agenda",
    path: "/agenda",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Agenda", backHref: "/" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/" },
    skeleton: "list",
    tab: { id: "agenda", label: "Agenda", activeOnChildren: true },
  },
  {
    id: "albums",
    path: "/album",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Album", backHref: "/galeri" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/galeri" },
    skeleton: "cards",
    tab: { id: "album", label: "Album", activeOnChildren: true },
  },
  {
    id: "album-detail",
    path: "/album",
    match: "children",
    chrome: {
      island: { variant: "sub", title: "", backHref: "/album" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 2, parent: "/album" },
    skeleton: "grid",
  },
  {
    id: "members",
    path: "/anggota",
    match: "exact",
    chrome: {
      island: {
        variant: "sub",
        title: ({ memberLabel }) => memberLabel,
        backHref: "/",
      },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/" },
    skeleton: "people",
    // Profil anggota tinggal di /profil/[slug], bukan anak /anggota.
    tab: {
      id: "anggota",
      label: ({ memberLabel }) => memberLabel,
      activeOnChildren: false,
    },
  },
  {
    id: "messages",
    path: "/pesan",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Pesan Anonim", backHref: "/" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/" },
    skeleton: "board",
    quickLabel: "Pesan",
  },
  {
    id: "wrapped",
    path: "/kilas-balik",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Kilas Balik", backHref: "/profil" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/profil" },
    skeleton: "cards",
    quickLabel: "Kilas Balik",
  },
  {
    id: "notifications",
    path: "/notifikasi",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Notifikasi", backHref: "/" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/" },
    skeleton: "list",
    quickLabel: "Notifikasi",
  },
  {
    id: "about",
    path: "/tentang",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Tentang", backHref: "/profil" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 1, parent: "/profil" },
    skeleton: "page",
    quickLabel: "Tentang",
  },
  {
    id: "privacy",
    path: "/privasi",
    match: "exact",
    chrome: {
      island: { variant: "sub", title: "Privasi", backHref: "/profil" },
      tabBarVisible: true,
      notificationPromptVisible: false,
    },
    motion: { level: 1, parent: "/profil" },
    skeleton: "page",
    quickLabel: "Privasi",
  },
  {
    id: "blog-detail",
    path: "/blog",
    match: "children",
    chrome: {
      island: { variant: "sub", title: "", backHref: "/blog" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 2, parent: "/blog" },
    skeleton: "article",
  },
  {
    id: "pin-detail",
    path: "/pin",
    match: "children",
    chrome: {
      island: { variant: "sub", title: "", backHref: "/galeri" },
      tabBarVisible: true,
      // Ajakannya melayang di atas foto dan komentar; Beranda dan Galeri tetap menawarkannya.
      notificationPromptVisible: false,
    },
    motion: { level: 2, parent: "/galeri" },
    skeleton: "pin",
  },
  {
    id: "member-profile",
    path: "/profil",
    match: "children",
    chrome: {
      island: { variant: "sub", title: "", backHref: "/anggota" },
      tabBarVisible: true,
      notificationPromptVisible: true,
    },
    motion: { level: 2, parent: "/anggota" },
    skeleton: "profile",
  },
];

export function normalizeAppPath(pathname: string): string {
  if (!pathname || pathname === "/") return "/";
  return pathname.replace(/\/+$/, "");
}

function matchesRoute(
  pathname: string,
  route: Pick<AppRouteDefinition, "match" | "path">,
): boolean {
  return route.match === "exact"
    ? pathname === route.path
    : pathname.startsWith(`${route.path}/`);
}

function resolveAppRoute(
  pathname: string,
): AppRouteDefinition | null {
  const normalized = normalizeAppPath(pathname);
  return (
    APP_ROUTE_REGISTRY.find((route) => matchesRoute(normalized, route)) ?? null
  );
}

/** Halaman tak dikenal memakai kerangka teks netral. */
export function resolveAppRouteSkeleton(pathname: string): SkeletonLayoutId {
  return resolveAppRoute(pathname)?.skeleton ?? "page";
}

export function resolveAppRouteMotion(
  pathname: string,
): AppRouteMotion | null {
  return resolveAppRoute(pathname)?.motion ?? null;
}

function resolveTitle(
  title: RouteTitle,
  context: Pick<AppNavigationContext, "memberLabel">,
): string {
  return typeof title === "function" ? title(context) : title;
}

function isAppTabSlot(id: AppTabId): id is AppTabSlot {
  return (APP_TAB_SLOTS as readonly AppTabId[]).includes(id);
}

function toAppTab(
  route: AppRouteDefinition,
  tab: RouteTabDefaults,
  labels: AppNavigationLabels,
): AppTab {
  const label =
    tab.id === "profile" && labels.profileLabel
      ? labels.profileLabel
      : resolveTitle(tab.label, {
          memberLabel: labels.memberLabel || DEFAULT_MEMBER_LABEL,
        });
  return {
    id: tab.id,
    href: route.path,
    label,
    activeOnChildren: tab.activeOnChildren,
  };
}

function appTab(id: AppTabId, labels: AppNavigationLabels): AppTab {
  for (const route of APP_ROUTE_REGISTRY) {
    if (route.tab?.id === id) return toAppTab(route, route.tab, labels);
  }
  throw new Error(`Tab "${id}" belum terdaftar di registry rute.`);
}

/** Empat tab bilah navigasi: Beranda, Galeri, tujuan pilihan admin, Profil. */
export function getAppTabs(
  slot: AppTabSlot,
  labels: AppNavigationLabels = {},
): AppTab[] {
  return (["home", "gallery", slot, "profile"] as const).map((id) =>
    appTab(id, labels),
  );
}

/** Pilihan tab ke-4 untuk form Setting, berlabel sama dengan bilahnya. */
export function getAppTabSlotOptions(labels: AppNavigationLabels = {}): AppTab[] {
  return APP_TAB_SLOTS.map((id) => appTab(id, labels));
}

/**
 * Ubin panel cepat Kapsul Atas: setiap tujuan yang tidak ada di bilah tab,
 * jadi tidak ada tombol yang tampil dua kali di layar yang sama.
 */
export function getAppQuickLinks(
  slot: AppTabSlot,
  labels: AppNavigationLabels = {},
): AppQuickLink[] {
  return APP_ROUTE_REGISTRY.flatMap((route) => {
    if (route.tab && isAppTabSlot(route.tab.id) && route.tab.id !== slot) {
      const { href, label } = toAppTab(route, route.tab, labels);
      return [{ href, label }];
    }
    return route.quickLabel ? [{ href: route.path, label: route.quickLabel }] : [];
  });
}

/** Unknown public paths keep the same main-island fallback as before. */
export function resolveAppChrome(
  pathname: string,
  context: AppNavigationContext,
): ResolvedAppChrome {
  const route = resolveAppRoute(pathname) ?? APP_ROUTE_REGISTRY[0]!;
  const defaults = route.chrome;
  const island = defaults.island;

  if (island.variant === "main") {
    return {
      ...defaults,
      island: {
        variant: "main",
        siteName: context.siteName,
        logoUrl: context.logoUrl,
      },
    };
  }

  // Tujuan yang dipilih sebagai tab ke-4 tampil sebagai halaman tab.
  if (route.match === "exact" && route.tab?.id === context.tabSlot) {
    return {
      ...defaults,
      island: { variant: "title", title: resolveTitle(route.tab.label, context) },
    };
  }

  return {
    ...defaults,
    island: {
      ...island,
      title: resolveTitle(island.title, context),
    },
  };
}

export function getTopLevelAppTabIndex(
  pathname: string,
  tabs: readonly Pick<AppTab, "href">[],
): number {
  const normalized = normalizeAppPath(pathname);
  return tabs.findIndex((tab) => tab.href === normalized);
}

/** Apakah `href` menandai halaman ini (termasuk halaman turunannya bila diminta). */
export function isAppPathActive(
  pathname: string,
  href: string,
  includeChildren = true,
): boolean {
  const normalized = normalizeAppPath(pathname);
  return (
    normalized === href ||
    (includeChildren && href !== "/" && normalized.startsWith(`${href}/`))
  );
}

export function getActiveAppTabIndex(
  pathname: string,
  tabs: readonly Pick<AppTab, "href" | "activeOnChildren">[],
): number {
  return tabs.findIndex((tab) =>
    isAppPathActive(pathname, tab.href, tab.activeOnChildren),
  );
}
