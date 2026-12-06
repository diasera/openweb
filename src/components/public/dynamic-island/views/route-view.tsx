"use client";

import { usePathname } from "next/navigation";
import { Bell, ChevronLeft, Plus, Search, X } from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { ThemeToggle } from "@/components/public/theme-toggle";
import { MusicQuickButton } from "@/components/public/music";
import { SiteLogo } from "@/components/public/site-logo";
import { destinationIcon } from "@/components/public/destination-icons";
import { LayoutPill, MotionLink, useAppMotion } from "@/components/motion";
import { IconButton, iconButtonClass } from "@/components/ui/icon-button";
import { eventPhase } from "@/lib/agenda/status";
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
      className={cn(styles.expandTrigger, className)}
    >
      {children}
    </button>
  );
}

/** Navigasi utama desktop menyatu di tengah Liquid Glass top bar (menggantikan Tab Bar bawah di >=1024px). */
function DesktopNavRail({ profileLabel }: { profileLabel: string }) {
  const pathname = usePathname();
  const activeIndex = getActiveAppTabIndex(pathname);

  return (
    <nav
      aria-label="Navigasi desktop"
      className="hidden items-center gap-0.5 lg:flex"
    >
      {DESKTOP_TABS.map((tab, index) => {
        const Icon = tab.icon;
        const active = activeIndex === index;
        const label = tab.id === "profile" ? profileLabel : tab.label;
        return (
          <MotionLink
            key={tab.id}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "motion-pressable relative inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold transition-colors",
              active
                ? "text-foreground"
                : "text-muted hover:text-foreground",
            )}
          >
            {active && (
              <LayoutPill
                layoutId="desktop-nav-pill"
                className="bg-surface/95 dark:bg-surface-elevated/90 border-border/70 border shadow-2xs"
              />
            )}
            <Icon
              className={cn(
                "relative z-10 size-4",
                active ? "text-primary-readable" : "opacity-80",
              )}
              aria-hidden="true"
            />
            <span className="relative z-10">{label}</span>
          </MotionLink>
        );
      })}
      <MotionLink
        href="/buat"
        className="motion-pressable gloss bg-primary text-primary-foreground ml-1.5 inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold"
      >
        <Plus className="size-4" strokeWidth={2.5} aria-hidden="true" />
        <span>Buat</span>
      </MotionLink>
    </nav>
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
  const now = useNow();
  const { unread: hasUnreadAnnouncement } = useUnreadAnnouncement(announcement);
  const eventOngoing = Boolean(
    event && now !== null && eventPhase(event, now) === "ongoing",
  );

  function renderLiveChip(fallback: React.ReactNode = null) {
    if (eventOngoing) {
      return (
        <IslandEventChip
          event={event}
          onExpand={() => onExpand()}
          fallback={fallback}
        />
      );
    }
    return (
      <IslandAnnouncementChip
        announcement={announcement}
        onExpand={() => onExpand()}
        fallback={
          <IslandEventChip
            event={event}
            onExpand={() => onExpand()}
            fallback={fallback}
          />
        }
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
        >
          <Search className="size-4.5" />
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

        <span className="lg:hidden">
          {renderLiveChip(<span className={styles.lens} aria-hidden="true" />)}
        </span>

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
              <X className="h-5 w-5" />
            ) : (
              <ChevronLeft className="h-5 w-5" />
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
    <div className="flex h-full items-center justify-between gap-2 px-2.5 lg:px-3">
      <div className="flex min-w-0 items-center gap-2">
        <ExpandTrigger
          onExpand={onExpand}
          label={expandLabel(config.title)}
          className="motion-pressable flex min-w-0 items-center gap-2 pr-1"
        >
          <span className="hidden lg:inline-flex">
            <SiteLogo name={brand.siteName} url={brand.logoUrl} size={30} />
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
