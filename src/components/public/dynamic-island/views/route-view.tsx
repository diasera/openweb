"use client";

import { useCallback, useMemo, useRef } from "react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import { ChevronLeft, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { MusicQuickButton } from "@/components/public/music";
import { SiteLogo } from "@/components/public/site-logo";
import {
  DESTINATION_ICONS,
  destinationIcon,
} from "@/components/public/destination-icons";
import {
  MotionLink,
  useAppMotion,
  useLiquidJelly,
  useLiquidScrub,
} from "@/components/motion";
import { IconButton, iconButtonClass } from "@/components/ui/icon-button";
import { eventClockIntervalMs, eventPhase } from "@/lib/agenda/status";
import { useNow } from "@/lib/hooks/use-now";
import { useViewportMode } from "@/lib/hooks/use-viewport-mode";
import { getActiveAppTabIndex, type AppTab } from "@/lib/navigation/app-routes";
import type {
  IslandAnnouncement,
  IslandBrand,
  IslandEvent,
  IslandExpandOptions,
  IslandRouteConfig,
} from "../dynamic-island.types";
import { IslandAnnouncementChip } from "./announcement-activity";
import { IslandEventChip } from "./event-activity";
import styles from "../dynamic-island.module.css";

const CreateIcon = DESTINATION_ICONS["/buat"];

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
 * Pemicu pencarian cepat: ikon kaca di ponsel, kolom semu "Cari… ⌘K" di
 * desktop. Keduanya membuka panel yang sama dengan kursor di kolom cari.
 */
function SearchTrigger({
  onExpand,
}: {
  onExpand: (options?: IslandExpandOptions) => void;
}) {
  return (
    <button
      type="button"
      onClick={() => onExpand({ focusSearch: true })}
      aria-label="Cari di situs"
      aria-haspopup="dialog"
      aria-keyshortcuts="Control+K Meta+K /"
      title="Cari (Ctrl/⌘ K)"
      className={iconButtonClass(
        "lg:flex lg:w-40 lg:items-center lg:justify-start lg:gap-2 lg:px-3 xl:w-48",
      )}
    >
      <Search className="size-4.5 shrink-0" aria-hidden="true" />
      <span className="text-muted hidden flex-1 text-left text-[13px] font-medium lg:inline">
        Cari…
      </span>
      <kbd
        aria-hidden="true"
        className="text-muted hidden font-mono text-[11px] font-semibold leading-none tracking-[0.08em] lg:inline"
      >
        ⌘K
      </kbd>
    </button>
  );
}

/**
 * Navigasi utama desktop menyatu di tengah Liquid Glass top bar (>=1024px):
 * memakai `useLiquidScrub` bersama sehingga klik maupun drag horizontal meluncurkan
 * tetesan pembesar (*pop-out magnifying droplet* + clipped loupe) melintasi menu.
 * Tab-nya sama dengan bilah navigasi ponsel, termasuk tab ke-4 pilihan admin.
 */
function DesktopNavRail({ tabs }: { tabs: readonly AppTab[] }) {
  const pathname = usePathname();
  const router = useRouter();
  const activeIndex = getActiveAppTabIndex(pathname, tabs);
  const railRef = useRef<HTMLDivElement>(null);
  const createBtnRef = useRef<HTMLDivElement>(null);
  const items = useMemo(
    () => tabs.map((tab) => ({ ...tab, icon: destinationIcon(tab.href) })),
    [tabs],
  );

  const createJelly = useLiquidJelly(createBtnRef, {
    axis: "both",
    maxShiftX: 10,
    maxShiftY: 10,
    maxStretchX: 0.11,
    maxStretchY: 0.12,
  });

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
          {items.map((tab, index) => {
            const Icon = tab.icon;
            const active = activeIndex === index;
            const highlighted = !scrub.lifted && scrub.previewIndex === index;
            return (
              <MotionLink
                key={tab.id}
                href={tab.href}
                draggable={false}
                data-desktop-tab={index}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "motion-pressable group relative z-10 inline-flex h-9 touch-pan-y select-none items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors duration-[var(--motion-fast)] ease-out",
                  highlighted
                    ? "text-foreground"
                    : "text-muted hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-white/[0.08]",
                )}
              >
                <Icon
                  className={cn(
                    "relative z-10 size-4 transition-transform duration-200 group-hover:scale-110",
                    highlighted ? "text-primary-readable" : "opacity-80",
                  )}
                  aria-hidden="true"
                />
                <span className="relative z-10">{tab.label}</span>
              </MotionLink>
            );
          })}
        </m.div>

        {/* Lensa pembesar lintas-browser saat tetesan desktop sedang meluncur/digeser */}
        {scrub.lifted && (
          <m.div
            aria-hidden="true"
            style={{ clipPath: scrub.loupeClipPath }}
            className="pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5"
          >
            {items.map((tab) => {
              const Icon = tab.icon;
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
                    <span>{tab.label}</span>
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
          <CreateIcon className="text-primary-readable size-4" strokeWidth={2.5} aria-hidden="true" />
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

/**
 * Isi kapsul saat diam. Halaman tab: identitas + pencarian + musik.
 * Halaman detail: Kembali, judul, lalu aksi halaman (menu ⋯); musik hanya
 * muncul selama diputar. Tema dan notifikasi tinggal di panel cepat & Profil.
 */
export function RouteView({
  config,
  brand,
  tabs,
  event,
  announcement = null,
  onExpand,
}: {
  config: IslandRouteConfig;
  brand: IslandBrand;
  tabs: readonly AppTab[];
  event: IslandEvent | null;
  announcement?: IslandAnnouncement | null;
  onExpand: (options?: IslandExpandOptions) => void;
}) {
  const { goBack } = useAppMotion();
  const isDesktop = useViewportMode() === "desktop";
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
        <SearchTrigger onExpand={onExpand} />
        <MusicQuickButton />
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

        {isDesktop && <DesktopNavRail tabs={tabs} />}

        <span className="lg:hidden">{renderLiveChip()}</span>

        {renderUtilityButtons()}
      </div>
    );
  }

  if (config.variant === "sub") {
    const hasActions = Boolean(config.actions);
    const hasPageActions = Boolean(config.right);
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
              "font-display block min-w-0 flex-1 truncate text-subhead font-bold lg:max-w-60 lg:flex-initial",
              hasActions || hasPageActions ? "text-left" : "text-center lg:text-left",
            )}
          >
            {config.title}
          </ExpandTrigger>
        </div>

        {isDesktop && !hasActions && <DesktopNavRail tabs={tabs} />}

        <div className="flex min-w-9 shrink-0 items-center justify-end gap-1">
          {hasActions ? (
            <>
              <span className="animate-control-pop flex items-center gap-1">
                {config.actions}
              </span>
              <MusicQuickButton onlyWhilePlaying />
            </>
          ) : hasPageActions && !isDesktop ? (
            <>
              {config.right}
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

      {isDesktop && <DesktopNavRail tabs={tabs} />}

      {renderUtilityButtons(config.right)}
    </div>
  );
}
