"use client";

import { useRef, useState } from "react";
import { CalendarPlus, ChevronDown } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { LiquidPopover } from "@/components/ui/liquid-popover";
import { cn } from "@/lib/utils/cn";

/**
 * Tombol "Tambah ke Kalender" dengan popover kaca cair portal (`LiquidPopover`)
 * yang otomatis menyesuaikan tepi layar dan masuk dengan pegas iOS 26.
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
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <div className={cn("inline-block", className)}>
      <button
        ref={triggerRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        onClick={() => setOpen((value) => !value)}
        className={buttonClass({ variant: "outline", size: "sm" })}
      >
        <CalendarPlus className="h-4 w-4" aria-hidden="true" /> Tambah ke Kalender
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform duration-200", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>

      <LiquidPopover
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        minWidth={232}
        role="menu"
        ariaLabel="Pilihan aplikasi kalender"
      >
        <a
          role="menuitem"
          href={icsHref}
          onClick={() => setOpen(false)}
          className="motion-pressable block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
        >
          Apple / Kalender Perangkat (.ics)
        </a>
        <a
          role="menuitem"
          href={googleHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => setOpen(false)}
          className="motion-pressable block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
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
            className="motion-pressable block rounded-xl px-3 py-2.5 text-sm font-medium outline-hidden transition-colors hover:bg-foreground/[0.06] focus-visible:bg-foreground/[0.06] dark:hover:bg-white/[0.08] dark:focus-visible:bg-white/[0.08]"
          >
            Outlook Web
          </a>
        )}
      </LiquidPopover>
    </div>
  );
}
