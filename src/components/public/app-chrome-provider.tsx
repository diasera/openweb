"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import {
  getAdminRouteNavigation,
  isAdminAuthRoute,
} from "@/lib/navigation/admin-routes";
import {
  getAppQuickLinks,
  getAppTabs,
  resolveAppChrome,
  type AppTabSlot,
} from "@/lib/navigation/app-routes";
import { PushKeyContext } from "./push-key";
import { TabBar } from "./tab-bar";
import { DynamicIslandContext } from "./dynamic-island/dynamic-island-context";
import { DynamicIslandViewport } from "./dynamic-island/dynamic-island-viewport";
import { onDemand } from "@/components/ui/on-demand";
import { ToastProvider } from "@/components/ui/toast";
import type {
  IslandAnnouncement,
  IslandEvent,
  IslandNotice,
  IslandNoticeInput,
  IslandNoticePatch,
  IslandPageActions,
  IslandRouteConfig,
  PageChromeConfig,
  PageChromeRegistration,
} from "./dynamic-island/dynamic-island.types";

const NotifPrompt = onDemand(() =>
  dynamic(() => import("./notif-prompt").then((mod) => mod.NotifPrompt), { ssr: false }),
);

function resolveChromeConfig(
  pathname: string,
  siteName: string,
  logoUrl: string | null | undefined,
  memberLabel: string,
  tabSlot: AppTabSlot,
): PageChromeConfig {
  if (isAdminAuthRoute(pathname)) {
    return {
      island: { variant: "title", title: "Profil Admin" },
      tabBarVisible: false,
      notificationPromptVisible: false,
    };
  }

  const adminNavigation = getAdminRouteNavigation(pathname);
  if (adminNavigation) {
    return {
      island: {
        variant: "sub",
        title: adminNavigation.title,
        backHref: adminNavigation.backHref,
      },
      tabBarVisible: true,
      notificationPromptVisible: false,
      profileTabLabel: "Admin",
    };
  }

  return resolveAppChrome(pathname, {
    siteName,
    logoUrl,
    memberLabel,
    tabSlot,
  });
}

function isAppChromeRoute(pathname: string) {
  return !isAdminAuthRoute(pathname);
}

/** Aksi halaman hanya menempel pada island bertombol Kembali (child view). */
function withPageActions(
  island: IslandRouteConfig,
  actions: IslandPageActions | null,
): IslandRouteConfig {
  return actions && island.variant === "sub" ? { ...island, ...actions } : island;
}

/**
 * Pemilik tunggal chrome aplikasi. Provider hidup di root layout sehingga
 * Kapsul Atas dan Tab Bar tidak pernah dibuat ulang saat navigasi.
 */
export function AppChromeProvider({
  siteName,
  logoUrl,
  tagline,
  memberLabel = "Anggota",
  tabSlot,
  nextEvent = null,
  latestAnnouncement = null,
  canSubscribePush = true,
  pushKey = null,
  children,
}: {
  siteName: string;
  logoUrl?: string | null;
  /** Ditampilkan di bawah nama situs pada panel cepat island. */
  tagline?: string | null;
  memberLabel?: string;
  /** Tab ke-4 bilah navigasi pilihan admin. */
  tabSlot: AppTabSlot;
  nextEvent?: IslandEvent | null;
  latestAnnouncement?: IslandAnnouncement | null;
  canSubscribePush?: boolean;
  /** Kunci publik Web Push; tanpa itu lonceng tetap jalan di dalam situs. */
  pushKey?: string | null;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [registered, setRegistered] = useState<{
    pathname: string;
    config: PageChromeRegistration;
  } | null>(null);
  const [pageActions, setPageActions] = useState<{
    pathname: string;
    actions: IslandPageActions;
  } | null>(null);
  const [notice, setNotice] = useState<IslandNotice | null>(null);
  const owner = useRef(0);
  const actionsOwner = useRef(0);
  const noticeCounter = useRef(0);
  const activeNoticeId = useRef<string | null>(null);
  const dismissTimer = useRef<{
    id: string;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  const scheduleDismiss = useCallback((id: string, duration?: number) => {
    if (activeNoticeId.current !== id) return;
    if (dismissTimer.current) clearTimeout(dismissTimer.current.timer);
    dismissTimer.current = null;
    if (!duration || !Number.isFinite(duration)) return;
    const timer = setTimeout(() => {
      setNotice((current) => (current?.id === id ? null : current));
      if (activeNoticeId.current === id) activeNoticeId.current = null;
      if (dismissTimer.current?.id === id) dismissTimer.current = null;
    }, duration);
    dismissTimer.current = { id, timer };
  }, []);

  useEffect(
    () => () => {
      if (dismissTimer.current) clearTimeout(dismissTimer.current.timer);
    },
    [],
  );

  const registerPage = useCallback(
    (registeredPathname: string, config: PageChromeRegistration) => {
      const id = ++owner.current;
      setRegistered({ pathname: registeredPathname, config });
      return () => {
        if (owner.current === id) setRegistered(null);
      };
    },
    [],
  );

  const registerActions = useCallback(
    (registeredPathname: string, actions: IslandPageActions) => {
      const id = ++actionsOwner.current;
      setPageActions({ pathname: registeredPathname, actions });
      return () => {
        if (actionsOwner.current === id) setPageActions(null);
      };
    },
    [],
  );

  const showNotice = useCallback(
    (input: IslandNoticeInput) => {
      const id = `island-notice-${++noticeCounter.current}`;
      const { duration, ...next } = input;
      activeNoticeId.current = id;
      setNotice({ id, ...next });
      scheduleDismiss(id, duration);
      return id;
    },
    [scheduleDismiss],
  );

  const updateNotice = useCallback(
    (id: string, patch: IslandNoticePatch) => {
      const { duration, ...next } = patch;
      if (activeNoticeId.current !== id) return;
      setNotice((current) =>
        current?.id === id ? { ...current, ...next } : current,
      );
      if (duration !== undefined) scheduleDismiss(id, duration);
    },
    [scheduleDismiss],
  );

  const dismissNotice = useCallback((id?: string) => {
    if (id && activeNoticeId.current !== id) return;
    if (dismissTimer.current) clearTimeout(dismissTimer.current.timer);
    dismissTimer.current = null;
    activeNoticeId.current = null;
    setNotice((current) => (!id || current?.id === id ? null : current));
  }, []);

  const context = useMemo(
    () => ({ registerPage, registerActions, showNotice, updateNotice, dismissNotice }),
    [dismissNotice, registerActions, registerPage, showNotice, updateNotice],
  );
  const fallback = resolveChromeConfig(pathname, siteName, logoUrl, memberLabel, tabSlot);
  const page: PageChromeConfig =
    registered?.pathname === pathname
      ? {
          island: registered.config.island ?? fallback.island,
          tabBarVisible:
            registered.config.tabBarVisible ?? fallback.tabBarVisible,
          notificationPromptVisible:
            registered.config.notificationPromptVisible ??
            fallback.notificationPromptVisible,
          profileTabLabel:
            registered.config.profileTabLabel ?? fallback.profileTabLabel,
        }
      : fallback;
  const visible = isAppChromeRoute(pathname);
  const profileLabel = page.profileTabLabel ?? "Profil";
  const tabs = useMemo(
    () => getAppTabs(tabSlot, { memberLabel, profileLabel }),
    [memberLabel, profileLabel, tabSlot],
  );
  const quickLinks = useMemo(
    () => getAppQuickLinks(tabSlot, { memberLabel }),
    [memberLabel, tabSlot],
  );

  const brand = useMemo(
    () => ({ siteName, logoUrl, tagline }),
    [siteName, logoUrl, tagline],
  );
  const activePageActions =
    pageActions?.pathname === pathname ? pageActions.actions : null;
  const islandRoute = useMemo(
    () => withPageActions(page.island, activePageActions),
    [activePageActions, page.island],
  );

  return (
    <PushKeyContext value={pushKey}>
      <DynamicIslandContext value={context}>
        <ToastProvider showNotice={showNotice} dismissNotice={dismissNotice}>
          {visible && (
            <>
              <div className="scroll-edge-top" aria-hidden="true" />
              <DynamicIslandViewport
                route={islandRoute}
                notice={notice}
                brand={brand}
                tabs={tabs}
                quickLinks={quickLinks}
                event={nextEvent}
                announcement={latestAnnouncement}
              />
            </>
          )}
          {children}
          {visible && page.tabBarVisible && (
            <>
              <div className="scroll-edge-bottom lg:hidden" aria-hidden="true" />
              <TabBar tabs={tabs} />
            </>
          )}
          {visible && canSubscribePush && page.notificationPromptVisible && (
            <NotifPrompt siteName={siteName} whenFailed={null} />
          )}
        </ToastProvider>
      </DynamicIslandContext>
    </PushKeyContext>
  );
}
