"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import dynamic from "next/dynamic";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import {
  MessageSquareHeart,
  Sparkles,
  Upload,
  type LucideIcon,
} from "lucide-react";
import { MotionLink, useLiquidJelly, useLiquidScrub } from "@/components/motion";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import type { MetaballOrbAction } from "@/components/ui/liquid-metaball";
import {
  DESTINATION_ICONS,
  destinationIcon,
} from "@/components/public/destination-icons";
import { APP_TAB_ROUTES, getActiveAppTabIndex } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";
import { resolveTabBarMinimized } from "./scroll-state";

const LiquidMetaballMenu = dynamic(
  () =>
    import("@/components/ui/liquid-metaball").then(
      (mod) => mod.LiquidMetaballMenu,
    ),
  { ssr: false },
);

const DESKTOP_MEDIA_QUERY = "(min-width: 1024px)";

type ViewportMode = "ssr" | "mobile" | "desktop";

function subscribeDesktopMedia(onChange: () => void) {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mq.addEventListener("change", onChange);
  return () => mq.removeEventListener("change", onChange);
}

function getViewportModeSnapshot(): ViewportMode {
  if (typeof window === "undefined") return "ssr";
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches ? "desktop" : "mobile";
}

function getViewportModeServerSnapshot(): ViewportMode {
  return "ssr";
}

function useViewportMode(): ViewportMode {
  return useSyncExternalStore(
    subscribeDesktopMedia,
    getViewportModeSnapshot,
    getViewportModeServerSnapshot,
  );
}

const CreateIcon = DESTINATION_ICONS["/buat"];

const TABS = APP_TAB_ROUTES.map(({ id, href, label }) => ({
  id,
  href,
  label,
  icon: destinationIcon(href),
}));

function useCompactOnScroll(pathname: string, enabled: boolean) {
  const [compact, setCompact] = useState(false);
  const lastY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    const resetFrame = requestAnimationFrame(() => setCompact(false));
    if (!enabled) {
      return () => cancelAnimationFrame(resetFrame);
    }
    let scrollFrame = 0;
    lastY.current = window.scrollY;
    function onScroll() {
      if (ticking.current) return;
      ticking.current = true;
      scrollFrame = requestAnimationFrame(() => {
        const y = window.scrollY;
        const delta = y - lastY.current;
        setCompact((prev) => resolveTabBarMinimized(y, delta, prev));
        lastY.current = y;
        ticking.current = false;
      });
    }
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(resetFrame);
      cancelAnimationFrame(scrollFrame);
      ticking.current = false;
      window.removeEventListener("scroll", onScroll);
    };
  }, [enabled, pathname]);

  return enabled ? compact : false;
}

/**
 * Tab Bar Mobile/Tablet bergaya kapsul modern Split Capsule Liquid Glass +
 * Liquid Metaball Quick-Action Orb (`+`) di Mobile & Desktop:
 * - Scroll ke bawah mengecilkan kapsul tab secara adaptif (`data-minimized="true"`),
 *   scroll ke atas memekarkannya kembali.
 * - Ketuk singkat `+` di mobile langsung ke `/buat`; tarik `+` ke atas atau tekan
 *   tahan membelah cair (SVG Metaball Union) memunculkan 3 aksi cepat kaca.
 * - Di desktop (`>= lg`), orb `+` kanan-bawah yang tenang membuka menu metaball
 *   yang sama dengan satu klik.
 */
export const TabBar = memo(function TabBar({
  profileLabel = "Profil",
}: {
  profileLabel?: string;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const viewport = useViewportMode();
  const isMobile = viewport === "mobile";
  const isDesktop = viewport === "desktop";
  const compact = useCompactOnScroll(pathname, isMobile);
  const activeIndex = getActiveAppTabIndex(pathname);
  const listRef = useRef<HTMLDivElement>(null);
  const fabWrapRef = useRef<HTMLDivElement>(null);
  const desktopOrbRef = useRef<HTMLDivElement>(null);
  const holdTimerRef = useRef<number>(0);
  const suppressNextClickRef = useRef(false);
  const [mobileMetaballOpen, setMobileMetaballOpen] = useState(false);
  const [mobileMetaballMounted, setMobileMetaballMounted] = useState(false);
  const [desktopMetaballOpen, setDesktopMetaballOpen] = useState(false);
  const [desktopMetaballMounted, setDesktopMetaballMounted] = useState(false);

  const openMobileMetaball = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setMobileMetaballOpen((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      if (value) setMobileMetaballMounted(true);
      return value;
    });
  }, []);

  const openDesktopMetaball = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    setDesktopMetaballOpen((prev) => {
      const value = typeof next === "function" ? next(prev) : next;
      if (value) setDesktopMetaballMounted(true);
      return value;
    });
  }, []);

  const closeAllMetaball = useCallback(() => {
    setMobileMetaballOpen(false);
    setDesktopMetaballOpen(false);
  }, []);

  useEffect(() => {
    const frame = requestAnimationFrame(closeAllMetaball);
    return () => cancelAnimationFrame(frame);
  }, [closeAllMetaball, pathname]);

  const metaballActions = useMemo<MetaballOrbAction[]>(
    () => [
      {
        id: "upload",
        label: "Unggah Media",
        icon: <Upload className="size-4.5" aria-hidden="true" />,
        dx: 0,
        dy: -62,
        onSelect: () => router.push("/buat" as Route),
      },
      {
        id: "pesan",
        label: "Pesan Anonim",
        icon: <MessageSquareHeart className="size-4.5" aria-hidden="true" />,
        dx: 0,
        dy: -118,
        onSelect: () => router.push("/pesan" as Route),
      },
      {
        id: "wrapped",
        label: "Kilas Balik 3D",
        icon: <Sparkles className="size-4.5" aria-hidden="true" />,
        dx: 0,
        dy: -174,
        onSelect: () => router.push("/kilas-balik" as Route),
      },
    ],
    [router],
  );

  const handleScrubCommit = useCallback(
    (index: number) => {
      const target = TABS[index];
      if (!target) return;
      if (index === activeIndex) {
        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
        return;
      }
      router.push(target.href as Route);
    },
    [activeIndex, router],
  );

  const scrub = useLiquidScrub(listRef, {
    activeIndex,
    itemSelector: "[data-tab-index]",
    onCommit: handleScrubCommit,
    measureKey: compact,
    verticalPinch: true,
    horizontalOverdrag: true,
    popOutScale: 1.24,
  });

  const handleFabPull = useCallback(
    (direction: "up" | "down" | "left" | "right") => {
      if (direction === "up") {
        openMobileMetaball(true);
      } else if (direction === "down") {
        openMobileMetaball(false);
      }
    },
    [openMobileMetaball],
  );

  const fabJelly = useLiquidJelly(fabWrapRef, {
    axis: "both",
    maxShiftX: 14,
    maxShiftY: 18,
    maxStretchX: 0.15,
    maxStretchY: 0.18,
    commitThresholdUpPx: 30,
    commitThresholdDownPx: 30,
    onCommitPull: handleFabPull,
  });

  const handleDesktopOrbPull = useCallback(
    (dir: "up" | "down" | "left" | "right") => {
      if (dir === "up") openDesktopMetaball(true);
    },
    [openDesktopMetaball],
  );

  const desktopJelly = useLiquidJelly(desktopOrbRef, {
    axis: "both",
    maxShiftX: 10,
    maxShiftY: 14,
    maxStretchX: 0.14,
    maxStretchY: 0.16,
    commitThresholdUpPx: 26,
    onCommitPull: handleDesktopOrbPull,
  });

  return (
    <>
      {/* ---- Mobile & Tablet Split Capsule Tab Bar + Metaball Orb ---- */}
      <nav
        data-minimized={compact ? "true" : "false"}
        className={cn(
          "motion-tabbar-shell safe-bottom safe-inline pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2.5 lg:hidden",
          compact && "translate-y-1",
        )}
        aria-label="Navigasi utama"
      >
        <m.div
          ref={listRef}
          style={{
            x: scrub.containerMotion.x,
            y: scrub.containerMotion.y,
            scaleX: scrub.containerMotion.scaleX,
            scaleY: scrub.containerMotion.scaleY,
            transformOrigin: scrub.containerOrigin,
          }}
          data-scrubbing={scrub.dragging || undefined}
          data-pinching={scrub.pinching || undefined}
          data-lifted={scrub.lifted || undefined}
          {...scrub.handlers}
          className="floating-tabbar pointer-events-auto relative flex touch-none select-none items-center overflow-visible"
        >
          {isMobile && (
            <CrystalGlass
              aria-hidden="true"
              fill
              clarity="sheet"
              bezel={compact ? 16 : 20}
              thickness={12}
              className="pointer-events-none z-0 rounded-full"
            />
          )}

          {scrub.ready && (
            <m.span
              aria-hidden="true"
              data-dragging={scrub.dragging ? "true" : "false"}
              data-lifted={scrub.lifted ? "true" : "false"}
              className={cn(
                "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
                scrub.lifted ? "z-20" : "z-[1]",
              )}
              style={{
                x: scrub.motionValues.x,
                y: scrub.motionValues.y,
                width: scrub.motionValues.width,
                height: scrub.motionValues.height,
                scaleX: scrub.motionValues.scaleX,
                scaleY: scrub.motionValues.scaleY,
              }}
            />
          )}

          <m.div
            data-tabbar-base
            style={{ clipPath: scrub.baseCutoutClipPath }}
            className={cn(
              "z-10 flex items-center gap-0.5 transition-[padding] duration-[var(--motion-control)] ease-out",
              compact ? "p-1" : "p-1.5",
            )}
          >
            {TABS.map((tab, index) => (
              <TabLink
                key={tab.id}
                {...tab}
                label={tab.id === "profile" ? profileLabel : tab.label}
                index={index}
                active={activeIndex === index}
                highlighted={!scrub.lifted && scrub.previewIndex === index}
                dragging={scrub.dragging}
                compact={compact}
              />
            ))}
          </m.div>

          {/* Lapisan lensa pembesar (Clipped Loupe 1.12×) lintas-browser */}
          {scrub.ready && (
            <m.div
              aria-hidden="true"
              style={{ clipPath: scrub.loupeClipPath }}
              className={cn(
                "pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5 transition-opacity duration-150",
                compact ? "p-1" : "p-1.5",
                scrub.lifted ? "opacity-100" : "opacity-0",
              )}
            >
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const label = tab.id === "profile" ? profileLabel : tab.label;
                return (
                  <span
                    key={`loupe-${tab.id}`}
                    className={cn(
                      "flex flex-col items-center justify-center rounded-full text-primary-readable",
                      compact ? "h-9.5 w-13 gap-0" : "h-11 w-15.5 gap-0.5",
                    )}
                  >
                    <span
                      className={cn(
                        "flex origin-center scale-[1.12] flex-col items-center justify-center",
                        compact ? "gap-0" : "gap-0.5",
                      )}
                    >
                      <Icon
                        className="size-5 fill-current/20"
                        strokeWidth={2.3}
                        aria-hidden="true"
                      />
                      {!compact && (
                        <span className="text-caption2 font-semibold">
                          {label}
                        </span>
                      )}
                    </span>
                  </span>
                );
              })}
            </m.div>
          )}
        </m.div>

        <m.div
          ref={fabWrapRef}
          {...fabJelly.handlers}
          data-pinching={fabJelly.pinching || undefined}
          style={{
            x: fabJelly.motionValues.x,
            y: fabJelly.motionValues.y,
            scaleX: fabJelly.motionValues.scaleX,
            scaleY: fabJelly.motionValues.scaleY,
            transformOrigin: fabJelly.transformOrigin,
          }}
          className="pointer-events-auto relative shrink-0 touch-none select-none overflow-visible"
        >
          {(mobileMetaballMounted || mobileMetaballOpen) && (
            <LiquidMetaballMenu
              open={mobileMetaballOpen}
              onClose={() => openMobileMetaball(false)}
              actions={metaballActions}
              ariaLabel="Aksi cepat cair"
            />
          )}

          <MotionLink
            href="/buat"
            aria-label={mobileMetaballOpen ? "Tutup aksi cepat" : "Buat pin (tarik ke atas untuk menu cepat)"}
            draggable={false}
            data-tab-fab
            onPointerDown={() => {
              suppressNextClickRef.current = false;
              window.clearTimeout(holdTimerRef.current);
              holdTimerRef.current = window.setTimeout(() => {
                suppressNextClickRef.current = true;
                openMobileMetaball((prev) => !prev);
              }, 340);
            }}
            onPointerUp={() => window.clearTimeout(holdTimerRef.current)}
            onPointerCancel={() => window.clearTimeout(holdTimerRef.current)}
            onContextMenu={(event) => {
              event.preventDefault();
              openMobileMetaball((prev) => !prev);
            }}
            onClick={(event) => {
              if (suppressNextClickRef.current || fabJelly.isClickSuppressed()) {
                event.preventDefault();
                suppressNextClickRef.current = false;
                return;
              }
              if (mobileMetaballOpen) {
                event.preventDefault();
                openMobileMetaball(false);
              }
            }}
            className={cn(
              "floating-action-button group relative z-10 grid shrink-0 touch-none select-none place-items-center rounded-full text-foreground transition-[width,height,color] duration-[var(--motion-control)] ease-out",
              compact ? "size-11.5" : "size-14",
            )}
          >
            {isMobile && (
              <CrystalGlass
                aria-hidden="true"
                fill
                clarity="sheet"
                variant={mobileMetaballOpen ? "tinted" : "regular"}
                bezel={compact ? 16 : 18}
                thickness={12}
                className="pointer-events-none z-0 rounded-full"
              />
            )}
            <CreateIcon
              className={cn(
                "motion-fab-icon relative z-10 transition-transform duration-300 group-hover:text-primary-readable",
                compact ? "size-5" : "size-5.5",
                mobileMetaballOpen && "rotate-45 text-primary-readable",
              )}
              strokeWidth={2.4}
              aria-hidden="true"
            />
          </MotionLink>
        </m.div>
      </nav>

      {/* ---- Desktop Floating Liquid Metaball Quick-Orb (quiet at rest) ---- */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-40 hidden lg:flex">
        <m.div
          ref={desktopOrbRef}
          {...desktopJelly.handlers}
          data-pinching={desktopJelly.pinching || undefined}
          style={{
            x: desktopJelly.motionValues.x,
            y: desktopJelly.motionValues.y,
            scaleX: desktopJelly.motionValues.scaleX,
            scaleY: desktopJelly.motionValues.scaleY,
            transformOrigin: desktopJelly.transformOrigin,
          }}
          className="pointer-events-auto relative overflow-visible"
        >
          {(desktopMetaballMounted || desktopMetaballOpen) && (
            <LiquidMetaballMenu
              open={desktopMetaballOpen}
              onClose={() => openDesktopMetaball(false)}
              actions={metaballActions}
              ariaLabel="Aksi cepat cair"
            />
          )}

          <button
            type="button"
            data-desktop-metaball-fab
            aria-label={desktopMetaballOpen ? "Tutup menu cepat" : "Buka aksi cepat cair"}
            aria-expanded={desktopMetaballOpen}
            aria-haspopup="menu"
            onClick={() => {
              if (desktopJelly.isClickSuppressed()) return;
              openDesktopMetaball((prev) => !prev);
            }}
            className="floating-action-button group relative z-10 grid size-12.5 place-items-center rounded-full text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {isDesktop && (
              <CrystalGlass
                aria-hidden="true"
                fill
                clarity="sheet"
                variant={desktopMetaballOpen ? "tinted" : "regular"}
                bezel={18}
                thickness={12}
                className="pointer-events-none z-0 rounded-full"
              />
            )}
            <CreateIcon
              className={cn(
                "relative z-10 size-5.5 transition-transform duration-300 group-hover:text-primary-readable",
                desktopMetaballOpen && "rotate-45 text-primary-readable",
              )}
              strokeWidth={2.4}
              aria-hidden="true"
            />
          </button>
        </m.div>
      </div>
    </>
  );
});

function TabLink({
  href,
  label,
  icon: Icon,
  active,
  highlighted,
  dragging,
  index,
  compact,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  highlighted: boolean;
  dragging: boolean;
  index: number;
  compact: boolean;
}) {
  return (
    <MotionLink
      href={href}
      prefetch={active ? false : undefined}
      draggable={false}
      onClick={(event) => {
        if (!active) return;
        event.preventDefault();
        const reduceMotion = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;
        window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      }}
      data-tab-index={index}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative z-10 flex touch-none select-none flex-col items-center justify-center rounded-full transition-[width,height,gap,color] duration-[var(--motion-control)] ease-out",
        compact ? "h-9.5 w-13 gap-0" : "h-11 w-15.5 gap-0.5",
        highlighted ? "text-primary-readable" : "text-muted hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "motion-tab-icon size-5",
          !highlighted && "opacity-80",
          active && !dragging && "animate-tab-pop fill-current/18",
        )}
        strokeWidth={highlighted ? 2.3 : 2}
        aria-hidden="true"
      />
      <span
        className={cn(
          "motion-tab-label text-caption2 font-semibold",
          compact
            ? "max-h-0 -translate-y-0.5 overflow-hidden opacity-0"
            : "max-h-5 translate-y-0 opacity-100",
        )}
      >
        {label}
      </span>
    </MotionLink>
  );
}
