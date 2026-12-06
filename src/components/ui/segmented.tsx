"use client";

import { useCallback, useId, useRef, type KeyboardEvent } from "react";
import * as m from "motion/react-m";
import { useLiquidScrub } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

/**
 * Segmented control iOS 26 Liquid Glass berbasis radiogroup (roving tabindex +
 * panah kiri/kanan + geser jari/kursor via `useLiquidScrub`):
 * - Tetesan kaca mengembang melewati tepi track (*pop-out droplet*) baik saat
 *   digeser maupun saat tap berpindah segmen.
 * - Lensa pembesar (`loupeClipPath` 1.1×) lintas-browser + cubitan elastis saat
 *   over-drag ke tepi kiri/kanan, tetap aman dengan `touch-pan-y` agar gulir
 *   halaman vertikal tidak pernah terganggu.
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
  const trackRef = useRef<HTMLDivElement>(null);
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const activeIndex = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );

  const handleCommit = useCallback(
    (index: number) => {
      const target = options[index];
      if (!target) return;
      onChange(target.value);
    },
    [onChange, options],
  );

  const scrub = useLiquidScrub(trackRef, {
    activeIndex,
    itemSelector: "[data-scrub-index]",
    onCommit: handleCommit,
    measureKey: options.length,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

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
    <m.div
      ref={trackRef}
      data-liquid-interactive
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
      className={cn(
        "liquid-pill-track relative grid touch-pan-y select-none auto-cols-fr grid-flow-col overflow-visible rounded-full p-1",
        className,
      )}
      role="radiogroup"
      aria-label={label}
      data-segmented-id={groupId}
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

      {options.map((option, index) => {
        const selected = value === option.value;
        const highlighted = scrub.previewIndex === index;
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
            data-scrub-index={index}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => handleKeyDown(index, event)}
            className={cn(
              "motion-pressable relative z-10 min-h-9 touch-pan-y select-none rounded-full px-3 py-1.5 text-sm font-medium transition-colors duration-200",
              highlighted
                ? "text-foreground"
                : "text-foreground/78 hover:text-foreground",
            )}
          >
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}

      {/* Lapisan lensa pembesar lintas-browser saat tetesan meluncur/digeser */}
      {scrub.ready && (
        <m.div
          aria-hidden="true"
          style={{ clipPath: scrub.loupeClipPath }}
          className={cn(
            "pointer-events-none absolute inset-0 z-30 grid auto-cols-fr grid-flow-col p-1 transition-opacity duration-150",
            scrub.lifted ? "opacity-100" : "opacity-0",
          )}
        >
          {options.map((option) => (
            <span
              key={`seg-loupe-${option.value}`}
              className="flex min-h-9 items-center justify-center rounded-full px-3 py-1.5 text-sm font-semibold text-foreground"
            >
              <span className="inline-block origin-center scale-[1.1]">
                {option.label}
              </span>
            </span>
          ))}
        </m.div>
      )}
    </m.div>
  );
}
