"use client";

import { useId, type FormEventHandler, type ReactNode, type RefObject } from "react";
import { Button } from "@/components/ui/button";
import { fieldClass } from "@/components/ui/input";
import { cn } from "@/lib/utils/cn";

interface InlineTextComposerProps {
  value: string;
  onValueChange: (value: string) => void;
  onSubmit: FormEventHandler<HTMLFormElement>;
  pending: boolean;
  placeholder: string;
  note?: string;
  hasError?: boolean;
  submitLabel?: string;
  submitIcon?: ReactNode;
  submitAriaLabel?: string;
  maxLength?: number;
  inputRef?: RefObject<HTMLInputElement | null>;
  /** Tombol kecil di depan kolom tulis (mis. nama tampilan komentar). */
  leading?: ReactNode;
}

/** Tampilan composer pill bersama untuk komentar dan pesan publik. */
export function InlineTextComposer({
  value,
  onValueChange,
  onSubmit,
  pending,
  placeholder,
  note,
  hasError = false,
  submitLabel = "Kirim",
  submitIcon,
  submitAriaLabel,
  maxLength = 500,
  inputRef,
  leading,
}: InlineTextComposerProps) {
  const inputId = useId();
  const showCounter = value.length >= Math.floor(maxLength * 0.8);
  return (
    <form onSubmit={onSubmit}>
      <div
        className={fieldClass(
          "within",
          cn("flex items-center gap-2 rounded-full p-1", !leading && "pl-4"),
        )}
      >
        {leading}
        <input
          id={inputId}
          name="content"
          ref={inputRef}
          value={value}
          onChange={(event) => onValueChange(event.target.value)}
          placeholder={placeholder}
          aria-label={placeholder.replace(/…$/, "")}
          maxLength={maxLength}
          className="placeholder:text-muted min-w-0 flex-1 bg-transparent text-base outline-hidden sm:text-sm"
        />
        {showCounter && (
          <span
            className={cn(
              "shrink-0 text-[0.68rem] font-semibold tabular-nums",
              value.length >= maxLength ? "text-danger" : "text-muted",
            )}
          >
            {value.length}/{maxLength}
          </span>
        )}
        <Button
          type="submit"
          size="sm"
          disabled={pending || !value.trim()}
          aria-label={submitAriaLabel}
          className={cn("min-h-9 px-4", submitIcon && "w-9 shrink-0 px-0")}
        >
          {pending ? "…" : (submitIcon ?? submitLabel)}
        </Button>
      </div>
      {note && (
        <p
          className={cn(
            "mt-2 px-1 text-xs",
            hasError ? "text-danger" : "text-muted",
          )}
        >
          {note}
        </p>
      )}
    </form>
  );
}
