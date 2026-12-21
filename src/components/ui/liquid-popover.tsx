"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { SPRING_SHEET } from "@/components/motion/springs";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import { useHydrated } from "@/lib/hooks/use-now";
import { cn } from "@/lib/utils/cn";

interface Coords {
  top: number;
  left: number;
  width?: number;
  originX: number;
  originY: "top" | "bottom";
}

const MENU_ITEM_SELECTOR = '[role="menuitem"]:not(:disabled)';

const MENU_ITEM_CLASS =
  "motion-pressable flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] disabled:opacity-45 dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]";

/**
 * Satu baris menu untuk `LiquidPopover role="menu"`: tautan biasa bila ada
 * `href` (unduhan berkas & aplikasi luar, bukan navigasi halaman), selain itu
 * tombol. Fokus panah atas/bawah diatur popover.
 */
export function LiquidMenuItem({
  href,
  external = false,
  icon,
  disabled,
  onSelect,
  children,
}: {
  href?: string;
  /** Tautan ke situs/aplikasi lain: tab baru tanpa akses `window.opener`. */
  external?: boolean;
  icon?: ReactNode;
  disabled?: boolean;
  onSelect?: () => void;
  children: ReactNode;
}) {
  if (href) {
    return (
      <a
        role="menuitem"
        href={href}
        onClick={onSelect}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : null)}
        className={MENU_ITEM_CLASS}
      >
        {icon}
        {children}
      </a>
    );
  }
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      className={MENU_ITEM_CLASS}
    >
      {icon}
      {children}
    </button>
  );
}

/**
 * Popover Liquid Glass terpusat berbasis portal (`sheet-panel`, flip otomatis
 * bila menyentuh tepi viewport, dan masuk dengan pegas optik modern).
 * Dipakai oleh `LiquidSelect`, `AddToCalendar`, menu aksi halaman, dan
 * pemilih lagu `MessageComposer`. Mode `menu` memfokuskan item pertama dan
 * mendukung panah, Home/End, serta Tab untuk menutup.
 */
export function LiquidPopover({
  open,
  onClose,
  anchorRef,
  children,
  align = "start",
  matchTriggerWidth = false,
  minWidth = 192,
  maxHeight = 280,
  role = "dialog",
  id,
  ariaLabel,
  className,
}: {
  open: boolean;
  onClose: () => void;
  anchorRef: RefObject<HTMLElement | null>;
  children: ReactNode;
  align?: "start" | "end";
  matchTriggerWidth?: boolean;
  minWidth?: number;
  maxHeight?: number;
  role?: "dialog" | "menu" | "listbox";
  id?: string;
  ariaLabel?: string;
  className?: string;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const hydrated = useHydrated();

  const reposition = useCallback(() => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    const rect = anchor.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const margin = 12;
    const gap = 8;

    const panelW = matchTriggerWidth
      ? Math.max(rect.width, minWidth)
      : Math.max(panelRef.current?.offsetWidth ?? minWidth, minWidth);
    const panelH = Math.min(panelRef.current?.offsetHeight ?? maxHeight, maxHeight);

    const spaceBelow = vh - rect.bottom - margin;
    const spaceAbove = rect.top - margin;
    const openUp = spaceBelow < Math.min(panelH, 180) && spaceAbove > spaceBelow;

    const top = openUp
      ? Math.max(margin, rect.top - gap - panelH)
      : Math.min(vh - margin - panelH, rect.bottom + gap);

    const rawLeft = align === "end" ? rect.right - panelW : rect.left;
    const left = Math.max(margin, Math.min(vw - margin - panelW, rawLeft));
    const anchorCenterX = rect.left + rect.width / 2;
    const originX = Math.max(16, Math.min(panelW - 16, anchorCenterX - left));

    setCoords({
      top,
      left,
      width: matchTriggerWidth ? Math.min(vw - margin * 2, Math.max(rect.width, minWidth)) : undefined,
      originX,
      originY: openUp ? "bottom" : "top",
    });
  }, [align, anchorRef, matchTriggerWidth, maxHeight, minWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(reposition);
    return () => cancelAnimationFrame(frame);
  }, [open, reposition]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef.current?.contains(target)) return;
      onClose();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
        anchorRef.current?.focus();
        return;
      }
      if (role !== "menu") return;
      if (event.key === "Tab") {
        event.preventDefault();
        onClose();
        anchorRef.current?.focus();
        return;
      }
      const items = Array.from(
        panelRef.current?.querySelectorAll<HTMLElement>(MENU_ITEM_SELECTOR) ?? [],
      );
      if (items.length === 0) return;
      const current = items.indexOf(document.activeElement as HTMLElement);
      const next =
        event.key === "ArrowDown"
          ? (current + 1) % items.length
          : event.key === "ArrowUp"
            ? (current - 1 + items.length) % items.length
            : event.key === "Home"
              ? 0
              : event.key === "End"
                ? items.length - 1
                : null;
      if (next === null) return;
      event.preventDefault();
      items[next]?.focus();
    }
    let rafId = 0;
    const scheduleReposition = () => {
      if (rafId) return;
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        reposition();
      });
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", scheduleReposition, { passive: true });
    window.addEventListener("scroll", scheduleReposition, { passive: true, capture: true });
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", scheduleReposition);
      window.removeEventListener("scroll", scheduleReposition, true);
    };
  }, [anchorRef, onClose, open, reposition, role]);

  // Menu yang baru terbuka langsung bisa dioperasikan keyboard; setelah item
  // dipilih, fokus kembali ke pemicu alih-alih hilang bersama panel.
  useEffect(() => {
    if (!open || role !== "menu") return;
    const panel = panelRef.current;
    const anchor = anchorRef.current;
    const frame = requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(MENU_ITEM_SELECTOR)
        ?.focus({ preventScroll: true });
    });
    return () => {
      cancelAnimationFrame(frame);
      if (panel?.contains(document.activeElement)) {
        anchor?.focus({ preventScroll: true });
      }
    };
  }, [anchorRef, open, role]);

  if (!hydrated) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          ref={panelRef}
          id={id}
          role={role}
          aria-label={ariaLabel}
          initial={{ scale: 0.86, y: coords?.originY === "bottom" ? 8 : -8, opacity: 0.01 }}
          animate={{ scale: 1, y: 0, opacity: 1 }}
          exit={{ opacity: 0, scale: 0.9, y: coords?.originY === "bottom" ? 6 : -6 }}
          transition={SPRING_SHEET}
          style={{
            position: "fixed",
            top: coords?.top ?? -9999,
            left: coords?.left ?? -9999,
            width: coords?.width,
            minWidth,
            transformOrigin: coords
              ? `${Math.round(coords.originX)}px ${coords.originY}`
              : "top center",
          }}
          className="z-60"
        >
          <CrystalGlass
            clarity="sheet"
            bezel={20}
            thickness={12}
            style={{ maxHeight }}
            className={cn(
              "glass-materialize overflow-y-auto overscroll-contain rounded-2xl p-1.5",
              className,
            )}
          >
            {children}
          </CrystalGlass>
        </m.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
