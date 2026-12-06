"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import * as m from "motion/react-m";
import type { LucideIcon } from "lucide-react";
import { MotionLink, useLiquidJelly, useLiquidScrub } from "@/components/motion";
import {
  LiquidGlassFilterSvg,
  useLiquidGlassFilter,
} from "@/components/ui/liquid-glass-surface";
import {
  DESTINATION_ICONS,
  destinationIcon,
} from "@/components/public/destination-icons";
import { APP_TAB_ROUTES, getActiveAppTabIndex } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";

const CreateIcon = DESTINATION_ICONS["/buat"];

const TABS = APP_TAB_ROUTES.map(({ id, href, label }) => ({
  id,
  href,
  label,
  icon: destinationIcon(href),
}));

function useCompactOnScroll(pathname: string) {
  const [compact, setCompact] = useState(false);
  const lastY = useRef(0);
  const ticking = useRef(false);

  useEffect(() => {
    const resetFrame = requestAnimationFrame(() => setCompact(false));
    let scrollFrame = 0;
    lastY.current = window.scrollY;
    function onScroll() {
      if (ticking.current) return;
      ticking.current = true;
      scrollFrame = requestAnimationFrame(() => {
        const y = window.scrollY;
        const goingDown = y > lastY.current + 6;
        const goingUp = y < lastY.current - 6;
        if (y < 56) setCompact(false);
        else if (goingDown) setCompact(true);
        else if (goingUp) setCompact(false);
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
  }, [pathname]);

  return compact;
}

/**
 * Tab Bar Mobile/Tablet bergaya Apple iOS 26 Split Capsule Liquid Glass:
 * - Kapsul Liquid Glass 4 tab utama di kiri (Beranda, Galeri, Blog, Profil)
 * - Lingkaran kaca `+` terpisah di kanan dengan cubitan jeli segala arah (`useLiquidJelly`)
 * - Geser jari HP maupun drag kursor (`useLiquidScrub`):
 *   - Tetesan aktif mengembang melewati tepi kapsul (*pop-out magnifying droplet*)
 *     dan meregang elastis baik saat digeser maupun saat tap melompati menu.
 *   - Lensa pembesar lintas-browser (*clipped magnifying loupe* `1.18×`) mengikuti
 *     tetesan kaca 120Hz langsung di GPU (jalan di Chrome, Safari iOS, & Firefox).
 *   - Tarik ke atas mencubit kapsul secara proporsional (`scaleX * scaleY ≈ 1`)
 *     dan memantul balik tajam ala Apple iOS 26 Presisi saat dilepas.
 * - Sengaja TANPA view-transition-name atau opacity < 1 pada <nav> agar tidak
 *   menciptakan CSS Backdrop Root sehingga blur + refraksi optik hidup 100%.
 */
export function TabBar({ profileLabel = "Profil" }: { profileLabel?: string }) {
  const pathname = usePathname();
  const router = useRouter();
  const compact = useCompactOnScroll(pathname);
  const activeIndex = getActiveAppTabIndex(pathname);
  const listRef = useRef<HTMLDivElement>(null);
  const fabWrapRef = useRef<HTMLDivElement>(null);
  const fabGlassRef = useRef<HTMLAnchorElement>(null);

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

  const fabJelly = useLiquidJelly(fabWrapRef, {
    axis: "both",
    maxShiftX: 14,
    maxShiftY: 16,
    maxStretchX: 0.15,
    maxStretchY: 0.17,
  });

  const barGlass = useLiquidGlassFilter(listRef, {
    variant: "clear",
    fallbackRadius: 30,
  });

  const fabGlass = useLiquidGlassFilter(fabGlassRef, {
    variant: "orb",
    fallbackRadius: 28,
  });

  return (
    <>
      <LiquidGlassFilterSvg
        filterId={barGlass.filterId}
        maps={barGlass.maps}
        variant={barGlass.variant}
      />
      <LiquidGlassFilterSvg
        filterId={fabGlass.filterId}
        maps={fabGlass.maps}
        variant={fabGlass.variant}
      />
      <nav
        className={cn(
          "motion-tabbar-shell safe-bottom safe-inline pointer-events-none fixed inset-x-0 bottom-0 z-40 flex items-center justify-center gap-2.5 lg:hidden",
          compact && "translate-y-1",
        )}
        aria-label="Navigasi utama"
      >
        <m.div
          ref={listRef}
          style={{
            ...barGlass.filterStyle,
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
          className={cn(
            "motion-tabbar-body floating-tabbar pointer-events-auto relative flex touch-none select-none items-center gap-0.5 overflow-visible transition-[padding] duration-300",
            compact ? "px-1.5 py-1" : "px-2 py-1.5",
          )}
        >
          {scrub.ready && (
            <m.span
              aria-hidden="true"
              data-dragging={scrub.dragging ? "true" : "false"}
              data-lifted={scrub.lifted ? "true" : "false"}
              className={cn("tab-active-pill", scrub.lifted ? "z-20" : "z-0")}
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

          {/* Lapisan lensa pembesar (Clipped Loupe 1.12×) lintas-browser:
              saat tetesan terangkat, lapisan dasar tetap netral 1.0× sementara
              isi di dalam batas tetesan menyala warna aksen dan membesar 1.12×
              pixel-by-pixel tanpa bayangan ganda. */}
          {scrub.ready && (
            <m.div
              aria-hidden="true"
              style={{ clipPath: scrub.loupeClipPath }}
              className={cn(
                "pointer-events-none absolute inset-0 z-30 flex items-center gap-0.5 transition-opacity duration-150",
                compact ? "px-1.5 py-1" : "px-2 py-1.5",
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
                      compact ? "h-9.5 w-13 gap-0" : "h-11.5 w-15.5 gap-0.5",
                    )}
                  >
                    <span className="flex origin-center scale-[1.12] flex-col items-center justify-center gap-0.5">
                      <Icon
                        className="size-5 fill-current/20"
                        strokeWidth={2.3}
                        aria-hidden="true"
                      />
                      {!compact && (
                        <span className="text-caption2 font-semibold leading-normal">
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
          className="pointer-events-auto shrink-0 touch-none select-none"
        >
          <MotionLink
            ref={fabGlassRef}
            href="/buat"
            aria-label="Buat pin"
            draggable={false}
            data-tab-fab
            style={fabGlass.filterStyle}
            className={cn(
              "floating-action-button group grid shrink-0 touch-none select-none place-items-center rounded-full text-foreground transition-[width,height,color] duration-300",
              compact ? "size-11.5" : "size-13.5",
            )}
          >
            <CreateIcon
              className={cn(
                "motion-fab-icon relative z-10 transition-colors group-hover:text-primary-readable",
                compact ? "size-5" : "size-5.5",
              )}
              strokeWidth={2.4}
              aria-hidden="true"
            />
          </MotionLink>
        </m.div>
      </nav>
    </>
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
        "motion-tab-item relative z-10 flex touch-none select-none flex-col items-center justify-center rounded-full transition-[width,height,gap,color] duration-200",
        compact ? "h-9.5 w-13 gap-0" : "h-11.5 w-15.5 gap-0.5",
        highlighted ? "text-primary-readable" : "text-muted hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "motion-tab-icon transition-transform duration-200",
          "size-5",
          !highlighted && "opacity-80",
          active && !dragging && "animate-tab-pop fill-current/18",
        )}
        strokeWidth={highlighted ? 2.3 : 2}
        aria-hidden="true"
      />
      <span
        className={cn(
          "motion-tab-label text-caption2 font-semibold leading-normal",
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
