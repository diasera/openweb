"use client";

import { useRef, useState } from "react";
import { CalendarPlus, ChevronDown } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { LiquidMenuItem, LiquidPopover } from "@/components/ui/liquid-popover";
import { cn } from "@/lib/utils/cn";

/**
 * Tombol "Tambah ke Kalender" dengan popover kaca cair portal (`LiquidPopover`)
 * yang otomatis menyesuaikan tepi layar dan masuk dengan gerak pegas halus.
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
  const close = () => setOpen(false);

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
        onClose={close}
        anchorRef={triggerRef}
        minWidth={232}
        role="menu"
        ariaLabel="Pilihan aplikasi kalender"
      >
        <LiquidMenuItem href={icsHref} onSelect={close}>
          Kalender Perangkat (.ics)
        </LiquidMenuItem>
        <LiquidMenuItem href={googleHref} external onSelect={close}>
          Google Calendar
        </LiquidMenuItem>
        {outlookHref && (
          <LiquidMenuItem href={outlookHref} external onSelect={close}>
            Outlook Web
          </LiquidMenuItem>
        )}
      </LiquidPopover>
    </div>
  );
}
