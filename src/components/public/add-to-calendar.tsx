"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { CalendarPlus, ChevronDown } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import {
  LiquidGlassFilterSvg,
  useLiquidGlassFilter,
} from "@/components/ui/liquid-glass-surface";
import { cn } from "@/lib/utils/cn";

/**
 * Satu tombol "Tambah ke Kalender" dengan navigasi keyboard lengkap
 * (ArrowUp/ArrowDown/Home/End/Escape + restorasi fokus ke trigger).
 */
export function AddToCalendar({
  icsHref,
  googleHref,
  outlookHref,
  className,
}: {
  icsHref: string;
  googleHref: string;
  outlookHref?: string;
  className?: string;
}) {
  const menuId = useId();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const popoverGlass = useLiquidGlassFilter(menuRef, {
    variant: "panel",
    enabled: open,
    fallbackRadius: 16,
  });

  useEffect(() => {
    if (!open) return;
    const closeOutside = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function focusItem(index: number) {
    const items = menuRef.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]');
    if (!items || items.length === 0) return;
    const wrapped = ((index % items.length) + items.length) % items.length;
    items[wrapped]?.focus();
  }

  function handleTriggerKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) {
        setOpen(true);
        requestAnimationFrame(() => focusItem(event.key === "ArrowUp" ? -1 : 0));
      } else {
        focusItem(event.key === "ArrowUp" ? -1 : 0);
      }
    }
  }

  function handleMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const items = Array.from(
      menuRef.current?.querySelectorAll<HTMLAnchorElement>('[role="menuitem"]') ?? [],
    );
    if (items.length === 0) return;
    const currentIndex = items.indexOf(document.activeElement as HTMLAnchorElement);

    if (event.key === "ArrowDown") {
      event.preventDefault();
      focusItem(currentIndex < 0 ? 0 : currentIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusItem(currentIndex < 0 ? items.length - 1 : currentIndex - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      focusItem(0);
    } else if (event.key === "End") {
      event.preventDefault();
      focusItem(items.length - 1);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  }

  return (
    <div ref={rootRef} className={cn("relative inline-block", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((value) => !value)}
        onKeyDown={handleTriggerKeyDown}
        className={buttonClass({ variant: "outline", size: "sm" })}
      >
        <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Tambah ke Kalender
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open && (
        <>
          <LiquidGlassFilterSvg
            filterId={popoverGlass.filterId}
            maps={popoverGlass.maps}
            variant={popoverGlass.variant}
          />
          <div
            id={menuId}
            ref={menuRef}
            role="menu"
            aria-label="Pilihan aplikasi kalender"
            onKeyDown={handleMenuKeyDown}
            style={popoverGlass.filterStyle}
            className="sheet-panel animate-fade-in absolute left-0 z-20 mt-2 w-58 overflow-hidden rounded-2xl p-1.5"
          >
            <a
              role="menuitem"
              href={icsHref}
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
            >
              Apple / Kalender Perangkat (.ics)
            </a>
            <a
              role="menuitem"
              href={googleHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
              className="block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
            >
              Google Calendar
            </a>
            {outlookHref && (
              <a
                role="menuitem"
                href={outlookHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpen(false)}
                className="block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
              >
                Outlook Web
              </a>
            )}
          </div>
        </>
      )}
    </div>
  );
}
