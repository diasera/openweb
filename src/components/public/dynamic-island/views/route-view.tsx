"use client";

import { useCallback, useRef, useState } from "react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { Bell, ChevronLeft, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { ThemeToggle } from "@/components/public/theme-toggle";
import { MusicQuickButton } from "@/components/public/music";
import { SiteLogo } from "@/components/public/site-logo";
import { destinationIcon } from "@/components/public/destination-icons";
import {
  MotionLink,
  SPRING_LIQUID_PILL,
  useAppMotion,
  useLiquidJelly,
  useLiquidScrub,
} from "@/components/motion";
import { IconButton, iconButtonClass } from "@/components/ui/icon-button";
import { eventClockIntervalMs, eventPhase } from "@/lib/agenda/status";
import { useNow } from "@/lib/hooks/use-now";
import { APP_TAB_ROUTES, getActiveAppTabIndex } from "@/lib/navigation/app-routes";
import type {
  IslandAnnouncement,
  IslandBrand,
  IslandEvent,
  IslandExpandOptions,
  IslandRouteConfig,
} from "../dynamic-island.types";
import {
  IslandAnnouncementChip,
  useUnreadAnnouncement,
} from "./announcement-activity";
import { IslandEventChip } from "./event-activity";
import styles from "../dynamic-island.module.css";

const DESKTOP_TABS = APP_TAB_ROUTES.map(({ id, href, label }) => ({
  id,
  href,
  label,
  icon: destinationIcon(href),
}));

/** Nama aksesibel memuat teks yang terlihat (WCAG 2.5.3 Label in Name). */
function expandLabel(visibleText: string) {
  return visibleText ? `${visibleText}, buka panel cepat` : "Buka panel cepat";
}

function ExpandTrigger({
  onExpand,
  children,
  className,
  label,
}: {
  onExpand: () => void;
  children: React.ReactNode;
  className?: string;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onExpand}
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      className={cn(styles.expandTrigger, "touch-none select-none", className)}
    >
      {children}
    </button>
  );
}

/**
 * Navigasi utama desktop menyatu di tengah Liquid Glass top bar (>=1024px):
 * memakai `useLiquidScrub` bersama sehingga klik maupun drag horizontal meluncurkan
 * tetesan pembesar (*pop-out magnifying droplet* + clipped loupe) melintasi menu.
 */
function DesktopNavRail({ profileLabel }: { profileLabel: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeIndex = getActiveAppTabIndex(pathname);
  const railRef = useRef<HTMLDivElement>(null);
  const createBtnRef = useRef<HTMLDivElement>(null);
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  const createJelly = useLiquidJelly(createBtnRef, {
    axis: "both",
    maxShiftX: 10,
    maxShiftY: 10,
    maxStretchX: 0.11,
    maxStretchY: 0.12,
  });

  const handleScrubCommit = useCallback(
    (index: number) => {
      const target = DESKTOP_TABS[index];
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

  const scrub = useLiquidScrub(railRef, {
    activeIndex,
    itemSelector: "[data-desktop-tab]",
    onCommit: handleScrubCommit,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  return (
    <nav
      aria-label="Navigasi desktop"
      className="hidden items-center gap-0.5 lg:flex"
    >
      <m.div
        ref={railRef}
        onMouseLeave={() => setHoveredIndex(null)}
        data-scrubbing={scrub.dragging || undefined}
        data-lifted={scrub.lifted || undefined}
        {...scrub.handlers}
        style={{
          x: scrub.containerMotion.x,
          y: scrub.containerMotion.y,
          scaleX: scrub.containerMotion.scaleX,
          scaleY: scrub.containerMotion.scaleY,
          transformOrigin: scrub.containerOrigin,
        }}
        className="relative flex select-none items-center gap-0.5 overflow-visible"
      >
        {scrub.ready && (
          <m.span
            aria-hidden="true"
            data-dragging={scrub.dragging ? "true" : "false"}
            data-lifted={scrub.lifted ? "true" : "false"}
            className={cn(
              "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
              scrub.lifted ? "z-20" : "z-0",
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
          style={{ clipPath: scrub.baseCutoutClipPath }}
          className="z-10 flex items-center gap-0.5"
        >
          {DESKTOP_TABS.map((tab, index) => {
            const Icon = tab.icon;
            const active = activeIndex === index;
            const highlighted = !scrub.lifted && scrub.previewIndex === index;
            const hovered = hoveredIndex === index && !active && !scrub.dragging;
            const label = tab.id === "profile" ? profileLabel : tab.label;
            return (
              <MotionLink
                key={tab.id}
                href={tab.href}
                draggable={false}
                data-desktop-tab={index}
                aria-current={active ? "page" : undefined}
                onMouseEnter={() => setHoveredIndex(index)}
                onFocus={() => setHoveredIndex(index)}
                onBlur={() => setHoveredIndex(null)}
                className={cn(
                  "motion-pressable relative z-10 inline-flex h-9 touch-pan-y select-none items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors",
                  highlighted
                    ? "text-foreground"
                    : "text-muted hover:text-foreground",
                )}
              >
                {hovered && (
                  <m.span
                    layoutId="desktop-nav-hover"
                    aria-hidden="true"
                    transition={SPRING_LIQUID_PILL}
                    className="pointer-events-none absolute inset-0 z-0 rounded-full bg-foreground/[0.06] ring-1 ring-inset ring-white/40 dark:bg-white/[0.08] dark:ring-white/15"
                  />
                )}
                <Icon
                  className={cn(
                    "relative z-10 size-4 transition-transform duration-200",
                    highlighted ? "text-primary-readable" : "opacity-80",
                    hovered && "scale-110",
                  )}
                  aria-hidden="true"
                />
                <span className="relative z-10">{label}</span>
              </MotionLink>
            );
          })}
        </m.div>

        {/* Lensa pembesar lintas-browser saat tetesan desktop sedang meluncur/digeser */}
        {scrub.ready && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className={cn(
              "pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5 transition-opacity duration-150",
              scrub.lifted ? "opacity-100" : "opacity-0",
            )}
          >
            {DESKTOP_TABS.map((tab) => {
              const Icon = tab.icon;
              const label = tab.id === "profile" ? profileLabel : tab.label;
              return (
                <span
                  key={`desktop-loupe-${tab.id}`}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-foreground"
                >
                  <span className="inline-flex origin-center scale-[1.1] items-center gap-1.5">
                    <Icon
                      className="size-4 text-primary-readable"
                      strokeWidth={2.3}
                      aria-hidden="true"
                    />
                    <span>{label}</span>
                  </span>
                </span>
              );
            })}
          </m.div>
        )}
      </m.div>

      <m.div
        ref={createBtnRef}
        {...createJelly.handlers}
        data-pinching={createJelly.pinching || undefined}
        style={{
          x: createJelly.motionValues.x,
          y: createJelly.motionValues.y,
          scaleX: createJelly.motionValues.scaleX,
          scaleY: createJelly.motionValues.scaleY,
          transformOrigin: createJelly.transformOrigin,
        }}
        className="ml-1.5 inline-flex shrink-0 touch-none select-none"
      >
        <MotionLink
          href="/buat"
          draggable={false}
          className="motion-pressable glass-button relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold text-foreground"
        >
          <Plus className="text-primary-readable size-4" strokeWidth={2.5} aria-hidden="true" />
          <span>Buat</span>
        </MotionLink>
      </m.div>
    </nav>
  );
}

/**
 * Daun kecil khusus lencana acara/pengumuman agar detak jam (adaptif)
 * tidak pernah me-re-render seluruh bilah navigasi `RouteView` tiap detik.
 */
function IslandLiveChip({
  event,
  announcement,
  onExpand,
}: {
  event: IslandEvent | null;
  announcement: IslandAnnouncement | null;
  onExpand: () => void;
}) {
  const intervalMs = eventClockIntervalMs(event);
  const now = useNow(intervalMs ?? 60_000, intervalMs !== null);
  const eventOngoing = Boolean(
    event && now !== null && eventPhase(event, now) === "ongoing",
  );

  if (eventOngoing) {
    return <IslandEventChip event={event} onExpand={onExpand} />;
  }
  return (
    <IslandAnnouncementChip
      announcement={announcement}
      onExpand={onExpand}
      fallback={<IslandEventChip event={event} onExpand={onExpand} />}
    />
  );
}

export function RouteView({
  config,
  brand,
  profileLabel = "Profil",
  event,
  announcement = null,
  onExpand,
}: {
  config: IslandRouteConfig;
  brand: IslandBrand;
  profileLabel?: string;
  event: IslandEvent | null;
  announcement?: IslandAnnouncement | null;
  onExpand: (options?: IslandExpandOptions) => void;
}) {
  const { goBack } = useAppMotion();
  const { unread: hasUnreadAnnouncement } = useUnreadAnnouncement(announcement);
  const handleExpandChip = useCallback(() => onExpand(), [onExpand]);

  function renderLiveChip() {
    return (
      <IslandLiveChip
        event={event}
        announcement={announcement}
        onExpand={handleExpandChip}
      />
    );
  }

  function renderUtilityButtons(extraRight?: React.ReactNode) {
    return (
      <div className="flex shrink-0 items-center gap-1">
        {extraRight}
        <MusicQuickButton />
        <IconButton
          onClick={() => onExpand({ focusSearch: true })}
          aria-label="Cari di situs"
          aria-haspopup="dialog"
          aria-keyshortcuts="Control+K Meta+K /"
          title="Cari (Ctrl/⌘ K)"
          className="xl:flex xl:w-auto xl:items-center xl:gap-1.5 xl:px-3"
        >
          <Search className="size-4.5 shrink-0" />
          <kbd className="text-muted hidden font-mono text-[11px] font-semibold leading-none tracking-[0.08em] xl:inline">
            ⌘K
          </kbd>
        </IconButton>
        <MotionLink
          href="/notifikasi"
          aria-label={hasUnreadAnnouncement ? "Notifikasi baru" : "Notifikasi"}
          className={cn(iconButtonClass(), "relative hidden sm:grid")}
        >
          <Bell className="size-4.5" />
          {hasUnreadAnnouncement && (
            <span className={styles.bellDot} aria-hidden="true" />
          )}
        </MotionLink>
        <ThemeToggle />
      </div>
    );
  }

  if (config.variant === "main") {
    return (
      <div className="flex h-full items-center justify-between gap-2 px-2 lg:px-3">
        <div className="flex min-w-0 items-center gap-2">
          <ExpandTrigger
            onExpand={onExpand}
            label={expandLabel(config.siteName)}
            className="motion-pressable flex min-w-0 items-center gap-2 pr-1"
          >
            <SiteLogo name={config.siteName} url={config.logoUrl} size={32} />
            <span className="font-display truncate text-subhead font-bold">
              {config.siteName}
            </span>
          </ExpandTrigger>
          <span className="hidden xl:inline-flex">{renderLiveChip()}</span>
        </div>

        <DesktopNavRail profileLabel={profileLabel} />

        <span className="lg:hidden">{renderLiveChip()}</span>

        {renderUtilityButtons()}
      </div>
    );
  }

  if (config.variant === "sub") {
    const hasActions = Boolean(config.actions);
    return (
      <div className="flex h-full items-center justify-between gap-2 px-2 lg:px-3">
        <div className="flex min-w-0 flex-1 items-center gap-2 lg:flex-initial">
          <IconButton
            onClick={() => goBack(config.backHref ?? "/")}
            aria-label={config.close ? "Tutup" : "Kembali"}
            className="shrink-0"
          >
            {config.close ? (
              <X className="size-5" />
            ) : (
              <ChevronLeft className="size-5" />
            )}
          </IconButton>
          <ExpandTrigger
            onExpand={onExpand}
            label={expandLabel(config.title)}
            className={cn(
              "font-display block min-w-0 flex-1 truncate text-subhead font-bold lg:max-w-52 lg:flex-initial",
              hasActions ? "text-left" : "text-center lg:text-left",
            )}
          >
            {config.title}
          </ExpandTrigger>
        </div>

        {!hasActions && <DesktopNavRail profileLabel={profileLabel} />}

        <div className="flex min-w-9 shrink-0 items-center justify-end gap-1">
          {hasActions ? (
            <>
              <span className="animate-control-pop flex items-center gap-1">
                {config.actions}
              </span>
              <MusicQuickButton onlyWhilePlaying />
            </>
          ) : (
            renderUtilityButtons(config.right)
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full items-center justify-between gap-2 px-2 lg:px-3">
      <div className="flex min-w-0 items-center gap-2">
        <ExpandTrigger
          onExpand={onExpand}
          label={expandLabel(config.title)}
          className="motion-pressable flex min-w-0 items-center gap-2 pr-1"
        >
          <span className="hidden lg:inline-flex">
            <SiteLogo name={brand.siteName} url={brand.logoUrl} size={32} />
          </span>
          <span className="font-display truncate text-subhead font-bold">
            {config.title}
          </span>
        </ExpandTrigger>
        <span className="lg:hidden">{renderLiveChip()}</span>
      </div>

      <DesktopNavRail profileLabel={profileLabel} />

      {renderUtilityButtons(config.right)}
    </div>
  );
}
