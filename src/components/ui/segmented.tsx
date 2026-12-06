"use client";

import { useId, useRef, type KeyboardEvent } from "react";
import { LayoutPill } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

/**
 * Segmented control iOS berbasis radiogroup (roving tabindex + panah kiri/kanan)
 * dengan indikator pil kontinu Motion `layoutId`.
 */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label = "Filter",
  className,
}: {
  options: { label: string; value: T }[];
  value: T;
  onChange: (v: T) => void;
  label?: string;
  className?: string;
}) {
  const groupId = useId();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectByIndex(nextIndex: number) {
    if (options.length === 0) return;
    const wrapped = ((nextIndex % options.length) + options.length) % options.length;
    const target = options[wrapped];
    if (!target) return;
    onChange(target.value);
    buttonRefs.current[wrapped]?.focus();
  }

  function handleKeyDown(index: number, event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      event.preventDefault();
      selectByIndex(index + 1);
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      event.preventDefault();
      selectByIndex(index - 1);
    } else if (event.key === "Home") {
      event.preventDefault();
      selectByIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      selectByIndex(options.length - 1);
    }
  }

  return (
    <div
      className={cn(
        "bg-surface-2 relative grid auto-cols-fr grid-flow-col rounded-full p-1",
        className,
      )}
      role="radiogroup"
      aria-label={label}
    >
      {options.map((option, index) => {
        const selected = value === option.value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              buttonRefs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            className={cn(
              "motion-pressable relative rounded-full py-1.5 text-sm font-medium transition-colors",
              selected ? "text-foreground" : "text-muted hover:text-foreground",
            )}
          >
            {selected && (
              <LayoutPill
                layoutId={`segmented-pill-${groupId}`}
                className="shadow-xs"
              />
            )}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
