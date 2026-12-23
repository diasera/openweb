"use client";

import {
  Fragment,
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import dynamic from "next/dynamic";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { MessageSquareHeart, Sparkles, type LucideIcon } from "lucide-react";
import { MotionLink, useLiquidJelly, useLiquidScrub } from "@/components/motion";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import type { MetaballOrbAction } from "@/components/ui/liquid-metaball";
import { onDemand } from "@/components/ui/on-demand";
import {
  DESTINATION_ICONS,
  destinationIcon,
} from "@/components/public/destination-icons";
import { useViewportMode } from "@/lib/hooks/use-viewport-mode";
import { getActiveAppTabIndex, type AppTab } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";

const LiquidMetaballMenu = onDemand(() =>
  dynamic(
    () =>
      import("@/components/ui/liquid-metaball").then(
        (mod) => mod.LiquidMetaballMenu,
      ),
    { ssr: false },
  ),
);

const CreateIcon = DESTINATION_ICONS["/buat"];

/** Tombol Buat berada di tengah: dua tab di kiri, dua tab di kanan. */
const CREATE_SLOT = 2;

const TAB_SIZE = "h-11 w-14";
const CREATE_SIZE = "size-11";

/** Tombol Buat kaca bersemburat aksen tanpa penyaring latar kedua. */
const CREATE_SURFACE =
  "crystal-glass-tinted shadow-[inset_0_0_0_1px_rgb(255_255_255/0.55),inset_0_1px_0_rgb(255_255_255/0.65),0_6px_16px_-10px_rgb(var(--primary)/0.7)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.14),inset_0_1px_0_rgb(255_255_255/0.14),0_6px_16px_-10px_rgb(var(--primary)/0.7)]";

/** Tahan atau tarik Buat ke atas: jalan pintas yang tidak punya tab sendiri. */
function useMetaballActions() {
  const router = useRouter();
  return useMemo<MetaballOrbAction[]>(
    () => [
      {
        id: "pesan",
        label: "Pesan Anonim",
        icon: <MessageSquareHeart className="size-4.5" aria-hidden="true" />,
        dx: 0,
        dy: -62,
        onSelect: () => router.push("/pesan" as Route),
      },
      {
        id: "wrapped",
        label: "Kilas Balik 3D",
        icon: <Sparkles className="size-4.5" aria-hidden="true" />,
        dx: 0,
        dy: -118,
        onSelect: () => router.push("/kilas-balik" as Route),
      },
    ],
    [router],
  );
}

/**
 * Bilah navigasi ponsel/tablet. Desktop (>= 1024px) memakai rel di kapsul
 * atas, jadi pohon ini (beserta pegas & ResizeObserver-nya) tidak dipasang.
 */
export const TabBar = memo(function TabBar({ tabs }: { tabs: readonly AppTab[] }) {
  const viewport = useViewportMode();
  if (viewport !== "mobile") return null;
  return <MobileTabBar tabs={tabs} />;
});

function MobileTabBar({ tabs }: { tabs: readonly AppTab[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeIndex = getActiveAppTabIndex(pathname, tabs);
  const items = useMemo(
    () => tabs.map((tab) => ({ ...tab, icon: destinationIcon(tab.href) })),
    [tabs],
  );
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
      const target = items[index];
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
    [activeIndex, items, router],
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
    maxShiftX: 10,
    maxShiftY: 18,
    maxStretchX: 0.15,
    maxStretchY: 0.18,
    commitThresholdUpPx: 30,
    commitThresholdDownPx: 30,
    onCommitPull: handleFabPull,
  });

  // Buat punya gestur sendiri (tahan/tarik), jadi tidak boleh memulai geser tab.
  const handleFabPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      event.stopPropagation();
      fabJelly.handlers.onPointerDown(event);
    },
    [fabJelly.handlers],
  );

  const createButton = (
    <m.div
      ref={fabWrapRef}
      onPointerDown={handleFabPointerDown}
      onClickCapture={fabJelly.handlers.onClickCapture}
      data-pinching={fabJelly.pinching || undefined}
      style={{
        x: fabJelly.motionValues.x,
        y: fabJelly.motionValues.y,
        scaleX: fabJelly.motionValues.scaleX,
        scaleY: fabJelly.motionValues.scaleY,
        transformOrigin: fabJelly.transformOrigin,
      }}
      className="relative mx-0.5 shrink-0 touch-none select-none overflow-visible"
    >
      {(metaballMounted || metaballOpen) && (
        <LiquidMetaballMenu
          open={metaballOpen}
          onClose={() => openMetaball(false)}
          onLoadFailed={() => {
            setMetaballOpen(false);
            setMetaballMounted(false);
          }}
          actions={metaballActions}
          ariaLabel="Aksi cepat cair"
        />
      )}

      <MotionLink
        href="/buat"
        aria-label={metaballOpen ? "Tutup aksi cepat" : "Buat pin (tahan untuk aksi cepat)"}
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
        className={cn(
          "floating-action-button group relative z-10 grid touch-none select-none place-items-center rounded-full text-primary-readable",
          CREATE_SIZE,
          CREATE_SURFACE,
        )}
      >
        <CreateIcon
          className={cn(
            "motion-fab-icon relative z-10 size-5.5 transition-transform duration-300",
            metaballOpen && "rotate-45",
          )}
          strokeWidth={2.5}
          aria-hidden="true"
        />
      </MotionLink>
    </m.div>
  );

  return (
    <nav
      className="safe-bottom safe-inline pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center lg:hidden"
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
          {items.map((tab, index) => (
            <Fragment key={tab.id}>
              {index === CREATE_SLOT && createButton}
              <TabLink
                href={tab.href}
                label={tab.label}
                icon={tab.icon}
                index={index}
                active={activeIndex === index}
                highlighted={!scrub.lifted && scrub.previewIndex === index}
                dragging={scrub.dragging}
              />
            </Fragment>
          ))}
        </m.div>

        {/* Lapisan lensa pembesar (Clipped Loupe 1.12×) lintas-browser */}
        {scrub.lifted && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5 p-1.5"
          >
            {items.map((tab, index) => {
              const Icon = tab.icon;
              return (
                <Fragment key={`loupe-${tab.id}`}>
                  {index === CREATE_SLOT && (
                    <span
                      className={cn(
                        "mx-0.5 grid shrink-0 place-items-center rounded-full text-primary-readable",
                        CREATE_SIZE,
                        CREATE_SURFACE,
                      )}
                    >
                      <CreateIcon className="size-5.5 scale-[1.12]" strokeWidth={2.5} aria-hidden="true" />
                    </span>
                  )}
                  <span
                    className={cn(
                      "flex flex-col items-center justify-center gap-0.5 rounded-full text-primary-readable",
                      TAB_SIZE,
                    )}
                  >
                    <span className="flex max-w-full origin-center scale-[1.12] flex-col items-center justify-center gap-0.5">
                      <Icon
                        className="size-5 fill-current/20"
                        strokeWidth={2.3}
                        aria-hidden="true"
                      />
                      <span className="text-caption2 text-foreground max-w-full truncate px-0.5 font-semibold">
                        {tab.label}
                      </span>
                    </span>
                  </span>
                </Fragment>
              );
            })}
          </m.div>
        )}
      </m.div>
    </nav>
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
        "relative z-10 flex touch-none select-none flex-col items-center justify-center gap-0.5 rounded-full transition-colors duration-[var(--motion-fast)] ease-out",
        TAB_SIZE,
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
      <span className="text-caption2 text-foreground max-w-full truncate px-0.5 font-semibold">
        {label}
      </span>
    </MotionLink>
  );
}
