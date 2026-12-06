"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { Check, ChevronDown } from "lucide-react";
import { fieldClass } from "@/components/ui/input";
import { LiquidPopover } from "@/components/ui/liquid-popover";
import { notifyFormChange } from "@/lib/hooks/use-form-dirty";
import { cn } from "@/lib/utils/cn";

export interface LiquidSelectOption {
  value: string;
  label: string;
}

/**
 * Pengganti `<select>` native dengan menu kaca cair (`LiquidPopover` + `.sheet-panel`):
 * mendukung controlled maupun uncontrolled + `<input type="hidden">` untuk `FormData`
 * serta pelacak dirty form admin.
 */
export function LiquidSelect({
  id,
  name,
  value: controlledValue,
  defaultValue = "",
  options,
  onChange,
  disabled = false,
  ariaLabel,
  placeholder = "Pilih…",
  icon,
  size = "md",
  className,
}: {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  options: readonly LiquidSelectOption[];
  onChange?: (value: string) => void;
  disabled?: boolean;
  ariaLabel?: string;
  placeholder?: string;
  icon?: ReactNode;
  size?: "sm" | "md";
  className?: string;
}) {
  const [internal, setInternal] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const listboxId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const hiddenRef = useRef<HTMLInputElement>(null);

  const current = controlledValue !== undefined ? controlledValue : internal;
  const activeOption = options.find((opt) => opt.value === current);

  function selectValue(next: string) {
    if (controlledValue === undefined) setInternal(next);
    onChange?.(next);
    setOpen(false);
    notifyFormChange(hiddenRef.current);
    triggerRef.current?.focus();
  }

  return (
    <>
      {name && <input ref={hiddenRef} type="hidden" name={name} value={current} />}
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-controls={listboxId}
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={() => setOpen((prev) => !prev)}
        className={fieldClass(
          "self",
          cn(
            "motion-pressable text-foreground flex w-full items-center justify-between gap-2 text-left outline-hidden disabled:opacity-50",
            size === "sm"
              ? "h-9 rounded-full px-3 text-xs font-medium"
              : "h-11 rounded-2xl px-4 text-base sm:text-sm",
            className,
          ),
        )}
      >
        <span className="flex min-w-0 items-center gap-1.5">
          {icon && <span className="text-muted shrink-0">{icon}</span>}
          <span className={cn("truncate", !activeOption && "text-muted")}>
            {activeOption?.label ?? placeholder}
          </span>
        </span>
        <ChevronDown
          className={cn(
            "text-muted size-4 shrink-0 transition-transform duration-200",
            open && "rotate-180",
          )}
          aria-hidden="true"
        />
      </button>

      <LiquidPopover
        id={listboxId}
        open={open}
        onClose={() => setOpen(false)}
        anchorRef={triggerRef}
        matchTriggerWidth
        role="listbox"
        ariaLabel={ariaLabel}
      >
        {options.map((opt) => {
          const selected = opt.value === current;
          return (
            <button
              key={opt.value}
              type="button"
              role="option"
              aria-selected={selected}
              onClick={() => selectValue(opt.value)}
              className={cn(
                "motion-pressable flex min-h-9.5 w-full items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left text-sm transition-colors",
                selected
                  ? "bg-primary/14 text-primary-readable font-semibold"
                  : "text-foreground hover:bg-foreground/6",
              )}
            >
              <span className="truncate">{opt.label}</span>
              {selected && <Check className="size-4 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </LiquidPopover>
    </>
  );
}
