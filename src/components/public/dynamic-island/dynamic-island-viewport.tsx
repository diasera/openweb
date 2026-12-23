"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useLiquidJelly } from "@/components/motion";
import type { AppQuickLink, AppTab } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";
import type {
  IslandAnnouncement,
  IslandBrand,
  IslandEvent,
  IslandExpandOptions,
  IslandNotice,
  IslandRouteConfig,
} from "./dynamic-island.types";
// Dimuat bersama halamannya: pesan "koneksi terputus" harus bisa tampil justru
// saat tidak ada jaringan untuk mengunduh penampilnya.
import { NoticeView } from "./views/notice-view";
import { RouteView } from "./views/route-view";
import { useUnreadAnnouncement } from "./views/announcement-activity";
import { useMusic } from "@/components/public/music";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import { onDemand } from "@/components/ui/on-demand";
import styles from "./dynamic-island.module.css";

const ExpandedRouteView = onDemand(() =>
  dynamic(
    () =>
      import("./views/expanded-route-view").then((mod) => mod.ExpandedRouteView),
    { ssr: false },
  ),
);

const MusicIslandView = onDemand(() =>
  dynamic(
    () => import("./views/music-island-view").then((mod) => mod.MusicIslandView),
    { ssr: false },
  ),
);

type IslandView =
  | { key: string; kind: "route"; config: IslandRouteConfig }
  | { key: string; kind: "notice"; notice: IslandNotice }
  | { key: string; kind: "music" }
  | { key: string; kind: "expandedRoute" };

interface IslandViewContext {
  brand: IslandBrand;
  tabs: readonly AppTab[];
  quickLinks: readonly AppQuickLink[];
  event: IslandEvent | null;
  announcement: IslandAnnouncement | null;
  onExpand: (options?: IslandExpandOptions) => void;
  onCollapse: () => void;
  onCloseMusic: () => void;
  focusSearch: boolean;
}

function renderView(view: IslandView, context: IslandViewContext) {
  if (view.kind === "notice") return <NoticeView notice={view.notice} />;
  if (view.kind === "music") return <MusicIslandView onLoadFailed={context.onCloseMusic} />;
  if (view.kind === "expandedRoute") {
    return (
      <ExpandedRouteView
        brand={context.brand}
        links={context.quickLinks}
        event={context.event}
        announcement={context.announcement}
        onNavigate={context.onCollapse}
        onLoadFailed={context.onCollapse}
        autoFocusSearch={context.focusSearch}
      />
    );
  }
  return (
    <RouteView
      config={view.config}
      brand={context.brand}
      tabs={context.tabs}
      event={context.event}
      announcement={context.announcement}
      onExpand={context.onExpand}
    />
  );
}

/** Pintasan pencarian cepat tidak boleh mencuri ketikan di kolom input/editor. */
function isTypingTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return (
    target.isContentEditable ||
    target.tagName === "INPUT" ||
    target.tagName === "TEXTAREA" ||
    target.tagName === "SELECT"
  );
}

const ISLAND_VIEW_TRANSITION = {
  duration: 0.16,
  ease: [0.22, 1, 0.36, 1] as const,
};

/**
 * Satu-satunya renderer Kapsul Atas (Pola Sarang Laba-Laba).
 * - Tampilan `route` memakai kunci stabil `"route"` sehingga navigasi antar menu
 *   di mobile & desktop TIDAK pernah membongkar tombol utilitas (musik/cari/tema)
 *   ataupun mereset pegas `DesktopNavRail`.
 * - Transisi antar mode (`route` <-> `expandedRoute` <-> `music` <-> `notice`)
 *   dijalankan penuh oleh Motion `<AnimatePresence mode="popLayout" initial={false}>`
 *   tanpa state machine CSS `onAnimationEnd` yang rentan deadlock `opacity: 0` di Android Chrome.
 */
export const DynamicIslandViewport = memo(function DynamicIslandViewport({
  route,
  notice,
  brand,
  tabs,
  quickLinks,
  event = null,
  announcement = null,
}: {
  route: IslandRouteConfig;
  notice: IslandNotice | null;
  brand: IslandBrand;
  /** Tab bilah navigasi; rel desktop menampilkan yang sama. */
  tabs: readonly AppTab[];
  /** Tujuan di luar bilah tab untuk panel cepat. */
  quickLinks: readonly AppQuickLink[];
  event?: IslandEvent | null;
  announcement?: IslandAnnouncement | null;
}) {
  const music = useMusic();
  const pathname = usePathname();
  const { unread: hasUnreadAnnouncement } = useUnreadAnnouncement(announcement);
  // Pathname saat panel dibuka: navigasi apa pun otomatis menutup panel karena
  // routeExpanded menjadi derived state, tanpa setState di effect.
  const [expanded, setExpanded] = useState<{
    path: string;
    focusSearch: boolean;
  } | null>(null);
  const routeExpanded = expanded !== null && expanded.path === pathname;
  const collapse = useCallback(() => setExpanded(null), []);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(null);
        return;
      }
      const commandK =
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k" &&
        !(event.target instanceof HTMLElement && event.target.isContentEditable);
      const slash =
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !isTypingTarget(event.target);
      if (!commandK && !slash) return;
      event.preventDefault();
      setExpanded({ path: pathname, focusSearch: true });
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [pathname]);

  const activeView = useMemo<IslandView>(() => {
    if (notice) {
      return {
        key: `notice:${notice.id}:${notice.status}`,
        kind: "notice",
        notice,
      };
    }
    if (music.expanded) {
      return {
        key: "music",
        kind: "music",
      };
    }
    if (routeExpanded) {
      return { key: "expandedRoute", kind: "expandedRoute" };
    }
    // Kunci stabil "route" menjamin seluruh ikon & rel desktop selalu utuh saat berpindah rute.
    return { key: "route", kind: "route", config: route };
  }, [music.expanded, notice, route, routeExpanded]);

  const activity = activeView.kind !== "route";
  const headerRef = useRef<HTMLElement>(null);

  const handlePullCommit = useCallback(
    (direction: "up" | "down" | "left" | "right") => {
      if (direction === "down" && !routeExpanded && !music.expanded) {
        setExpanded({ path: pathname, focusSearch: false });
      } else if (direction === "up") {
        if (music.expanded) music.closePlayer();
        else if (routeExpanded) setExpanded(null);
      }
    },
    [music, pathname, routeExpanded],
  );

  // Fisika tetesan air mata penjaga volume (scaleX * scaleY ≈ 1) + pantulan pegas optik modern
  const islandJelly = useLiquidJelly(headerRef, {
    axis: "y",
    allowDown: !routeExpanded && !music.expanded,
    allowUp: routeExpanded || music.expanded,
    disabled: Boolean(notice),
    maxShiftY: 22,
    maxStretchY: 0.16,
    volumeFactor: 0.84,
    commitThresholdDownPx: 26,
    commitThresholdUpPx: 28,
    ignoreTypingTargets: true,
    respectInnerScroll: true,
    suppressClickMs: 260,
    onCommitPull: handlePullCommit,
  });

  const handleExpand = useCallback(
    (options?: IslandExpandOptions) => {
      setExpanded({
        path: pathname,
        focusSearch: Boolean(options?.focusSearch),
      });
    },
    [pathname],
  );

  // Wilayah live selalu terpasang untuk pembaca layar.
  const liveAnnouncement = notice
    ? [notice.title, notice.description].filter(Boolean).join(". ")
    : "";
  const errorNotice = notice?.status === "error";

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {errorNotice ? "" : liveAnnouncement}
      </p>
      <p className="sr-only" role="alert" aria-atomic="true">
        {errorNotice ? liveAnnouncement : ""}
      </p>
      {(routeExpanded || music.expanded) && (
        <div
          className={styles.backdrop}
          onClick={() => {
            if (islandJelly.isClickSuppressed()) return;
            if (routeExpanded) collapse();
            if (music.expanded) music.closePlayer();
          }}
          aria-hidden="true"
        />
      )}
      <div className={styles.slot}>
        <m.header
          ref={headerRef}
          style={{
            y: islandJelly.motionValues.y,
            scaleX: islandJelly.motionValues.scaleX,
            scaleY: islandJelly.motionValues.scaleY,
            transformOrigin: islandJelly.transformOrigin,
          }}
          data-dynamic-island
          data-pinching={islandJelly.pinching || undefined}
          data-island-view={activeView.kind}
          {...islandJelly.handlers}
          onDragStart={(event) => event.preventDefault()}
          className={cn(
            "select-none touch-pan-x",
            styles.shell,
            activity ? styles.activity : styles.route,
            activeView.kind === "notice" && styles.noticeActivity,
            activeView.kind === "music" && styles.musicActivity,
            activeView.kind === "music" &&
              music.queueOpen &&
              music.tracks.length > 1 &&
              styles.musicActivityQueue,
            activeView.kind === "expandedRoute" && styles.expandedRoute,
            activeView.kind === "expandedRoute" &&
              Boolean(event) !== hasUnreadAnnouncement &&
              styles.expandedRouteEvent,
            activeView.kind === "expandedRoute" &&
              Boolean(event) &&
              hasUnreadAnnouncement &&
              styles.expandedRouteBoth,
          )}
        >
          <CrystalGlass
            clarity={activity ? "sheet" : "chrome"}
            bezel={activity ? 26 : 18}
            thickness={activity ? 14 : 11}
            className={styles.glassPane}
          >
            <div className={styles.stage}>
              <AnimatePresence mode="popLayout" initial={false}>
                <m.div
                  key={activeView.key}
                  initial={{ opacity: 0, y: 3, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -3, scale: 0.97, pointerEvents: "none" }}
                  transition={ISLAND_VIEW_TRANSITION}
                  className={styles.content}
                >
                  {renderView(activeView, {
                    brand,
                    tabs,
                    quickLinks,
                    event,
                    announcement,
                    onExpand: handleExpand,
                    onCollapse: collapse,
                    onCloseMusic: music.closePlayer,
                    focusSearch: Boolean(expanded?.focusSearch),
                  })}
                </m.div>
              </AnimatePresence>
            </div>
          </CrystalGlass>
        </m.header>
      </div>
    </>
  );
});
