"use client";

import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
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
import { useViewportMode } from "@/lib/hooks/use-viewport-mode";
import { APP_TAB_ROUTES, getActiveAppTabIndex } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";

const LiquidMetaballMenu = dynamic(
  () =>
    import("@/components/ui/liquid-metaball").then(
      (mod) => mod.LiquidMetaballMenu,
    ),
  { ssr: false },
);

const CreateIcon = DESTINATION_ICONS["/buat"];

const TABS = APP_TAB_ROUTES.map(({ id, href, label }) => ({
  id,
  href,
  label,
  icon: destinationIcon(href),
}));

function useMetaballActions() {
  const router = useRouter();
  return useMemo<MetaballOrbAction[]>(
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
}

/**
 * Pemisah viewport terpusat: hanya memasang pohon MobileTabBar di ponsel/tablet
 * dan hanya memasang DesktopQuickOrb di desktop (>= 1024px) sehingga 0 `useSpring`
 * atau `ResizeObserver` menganggur di latar belakang.
 */
export const TabBar = memo(function TabBar({
  profileLabel = "Profil",
}: {
  profileLabel?: string;
}) {
  const viewport = useViewportMode();

  if (viewport === "mobile") {
    return <MobileTabBar profileLabel={profileLabel} />;
  }
  if (viewport === "desktop") {
    return <DesktopQuickOrb />;
  }
  return null;
});

function MobileTabBar({ profileLabel }: { profileLabel: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeIndex = getActiveAppTabIndex(pathname);
  const listRef = useRef<HTMLDivElement>(null);
  const fabWrapRef = useRef<HTMLDivElement>(null);
  const holdTimerRef = useRef<number>(0);
  const suppressNextClickRef = useRef(false);
  const [metaballOpen, setMetaballOpen] = useState(false);
  const [metaballMounted, setMetaballMounted] = useState(false);
  const metaballActions = useMetaballActions();

  const openMetaball = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    if (next !== false) setMetaballMounted(true);
    setMetaballOpen(next);
  }, []);

  useEffect(() => {
    if (!metaballOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMetaballOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [metaballOpen]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMetaballOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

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
    verticalPinch: true,
    horizontalOverdrag: true,
    popOutScale: 1.24,
  });

  const handleFabPull = useCallback(
    (direction: "up" | "down" | "left" | "right") => {
      if (direction === "up") {
        openMetaball(true);
      } else if (direction === "down") {
        openMetaball(false);
      }
    },
    [openMetaball],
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

  return (
    <nav
      className="safe-bottom safe-inline pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2.5 lg:hidden"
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
        <CrystalGlass
          aria-hidden="true"
          fill
          clarity="sheet"
          className="pointer-events-none z-0 rounded-full"
        />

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
          className="z-10 flex items-center gap-0.5 p-1.5"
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
            />
          ))}
        </m.div>

        {/* Lapisan lensa pembesar (Clipped Loupe 1.12×) lintas-browser */}
        {scrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5 p-1.5 transition-opacity duration-150",
              scrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            {TABS.map((tab) => {
              const Icon = tab.icon;
              const label = tab.id === "profile" ? profileLabel : tab.label;
              return (
                <span
                  key={`loupe-${tab.id}`}
                  className="flex h-11 w-15.5 flex-col items-center justify-center gap-0.5 rounded-full text-primary-readable"
                >
                  <span className="flex origin-center scale-[1.12] flex-col items-center justify-center gap-0.5">
                    <Icon
                      className="size-5 fill-current/20"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                    <span className="text-caption2 font-semibold">{label}</span>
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
        {(metaballMounted || metaballOpen) && (
          <LiquidMetaballMenu
            open={metaballOpen}
            onClose={() => openMetaball(false)}
            actions={metaballActions}
            ariaLabel="Aksi cepat cair"
          />
        )}

        <MotionLink
          href="/buat"
          aria-label={
            metaballOpen
              ? "Tutup aksi cepat"
              : "Buat pin (tarik ke atas untuk menu cepat)"
          }
          draggable={false}
          data-tab-fab
          onPointerDown={() => {
            suppressNextClickRef.current = false;
            window.clearTimeout(holdTimerRef.current);
            holdTimerRef.current = window.setTimeout(() => {
              suppressNextClickRef.current = true;
              openMetaball((prev) => !prev);
            }, 340);
          }}
          onPointerUp={() => window.clearTimeout(holdTimerRef.current)}
          onPointerCancel={() => window.clearTimeout(holdTimerRef.current)}
          onContextMenu={(event) => {
            event.preventDefault();
            openMetaball((prev) => !prev);
          }}
          onClick={(event) => {
            if (suppressNextClickRef.current || fabJelly.isClickSuppressed()) {
              event.preventDefault();
              suppressNextClickRef.current = false;
              return;
            }
            if (metaballOpen) {
              event.preventDefault();
              openMetaball(false);
            }
          }}
          className="floating-action-button group relative z-10 grid size-14 shrink-0 touch-none select-none place-items-center rounded-full text-foreground"
        >
          <CrystalGlass
            aria-hidden="true"
            fill
            clarity="sheet"
            variant={metaballOpen ? "tinted" : "regular"}
            className="pointer-events-none z-0 rounded-full"
          />
          <CreateIcon
            className={cn(
              "motion-fab-icon relative z-10 size-5.5 transition-transform duration-300 group-hover:text-primary-readable",
              metaballOpen && "rotate-45 text-primary-readable",
            )}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </MotionLink>
      </m.div>
    </nav>
  );
}

function DesktopQuickOrb() {
  const pathname = usePathname();
  const desktopOrbRef = useRef<HTMLDivElement>(null);
  const [metaballOpen, setMetaballOpen] = useState(false);
  const [metaballMounted, setMetaballMounted] = useState(false);
  const metaballActions = useMetaballActions();

  const openMetaball = useCallback((next: boolean | ((prev: boolean) => boolean)) => {
    if (next !== false) setMetaballMounted(true);
    setMetaballOpen(next);
  }, []);

  useEffect(() => {
    if (!metaballOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setMetaballOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [metaballOpen]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setMetaballOpen(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  const handleOrbPull = useCallback(
    (dir: "up" | "down" | "left" | "right") => {
      if (dir === "up") openMetaball(true);
    },
    [openMetaball],
  );

  const desktopJelly = useLiquidJelly(desktopOrbRef, {
    axis: "both",
    maxShiftX: 10,
    maxShiftY: 14,
    maxStretchX: 0.14,
    maxStretchY: 0.16,
    commitThresholdUpPx: 26,
    onCommitPull: handleOrbPull,
  });

  return (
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
        {(metaballMounted || metaballOpen) && (
          <LiquidMetaballMenu
            open={metaballOpen}
            onClose={() => openMetaball(false)}
            actions={metaballActions}
            ariaLabel="Aksi cepat cair"
          />
        )}

        <button
          type="button"
          data-desktop-metaball-fab
          aria-label={metaballOpen ? "Tutup menu cepat" : "Buka aksi cepat cair"}
          aria-expanded={metaballOpen}
          aria-haspopup="menu"
          onClick={() => {
            if (desktopJelly.isClickSuppressed()) return;
            openMetaball((prev) => !prev);
          }}
          className="floating-action-button group relative z-10 grid size-12.5 place-items-center rounded-full text-foreground outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <CrystalGlass
            aria-hidden="true"
            fill
            clarity="sheet"
            variant={metaballOpen ? "tinted" : "regular"}
            className="pointer-events-none z-0 rounded-full"
          />
          <CreateIcon
            className={cn(
              "relative z-10 size-5.5 transition-transform duration-300 group-hover:text-primary-readable",
              metaballOpen && "rotate-45 text-primary-readable",
            )}
            strokeWidth={2.4}
            aria-hidden="true"
          />
        </button>
      </m.div>
    </div>
  );
}

function TabLink({
  href,
  label,
  icon: Icon,
  active,
  highlighted,
  dragging,
  index,
}: {
  href: string;
  label: string;
  icon: LucideIcon;
  active: boolean;
  highlighted: boolean;
  dragging: boolean;
  index: number;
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
        "relative z-10 flex h-11 w-15.5 touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full transition-colors duration-[var(--motion-fast)] ease-out",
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
      <span className="text-caption2 font-semibold">{label}</span>
    </MotionLink>
  );
}
