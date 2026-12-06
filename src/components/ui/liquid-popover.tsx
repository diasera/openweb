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
  originY: "top" | "bottom";
}

/**
 * Popover Liquid Glass terpusat berbasis portal (`sheet-panel`, flip otomatis
 * bila menyentuh tepi viewport, dan masuk dengan pegas iOS 26).
 * Dipakai oleh `LiquidSelect`, `AddToCalendar`, dan pemilih lagu `MessageComposer`.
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

    setCoords({
      top,
      left,
      width: matchTriggerWidth ? Math.min(vw - margin * 2, Math.max(rect.width, minWidth)) : undefined,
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
      }
    }
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition, { passive: true });
    window.addEventListener("scroll", reposition, { passive: true, capture: true });
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [anchorRef, onClose, open, reposition]);

  if (!hydrated) return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          ref={panelRef}
          id={id}
          role={role}
          aria-label={ariaLabel}
          initial={{ scale: 0.94, y: coords?.originY === "bottom" ? 6 : -6 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: coords?.originY === "bottom" ? 4 : -4 }}
          transition={SPRING_SHEET}
          style={{
            position: "fixed",
            top: coords?.top ?? -9999,
            left: coords?.left ?? -9999,
            width: coords?.width,
            minWidth,
            transformOrigin: coords?.originY === "bottom" ? "bottom center" : "top center",
          }}
          className="z-60"
        >
          <CrystalGlass
            clarity="sheet"
            bezel={20}
            thickness={12}
            style={{ maxHeight }}
            className={cn(
              "animate-fade-in overflow-y-auto overscroll-contain rounded-2xl p-1.5",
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
