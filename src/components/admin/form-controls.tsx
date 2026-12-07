"use client";

import {
  useRef,
  useState,
  type ComponentPropsWithRef,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from "react";
import { Check } from "lucide-react";
import { Field } from "@/components/ui/field";
import { fieldClass, Input } from "@/components/ui/input";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { LiquidSelect } from "@/components/ui/liquid-select";
import { PasswordInput } from "@/components/ui/password-input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { notifyFormChange } from "@/lib/hooks/use-form-dirty";
import { cn } from "@/lib/utils/cn";

/**
 * Seluruh bentuk field form admin di satu file (pola sarang laba-laba):
 * Pengaturan, dialog anggota/acara/album/admin, dan editor artikel memakai
 * kontrol yang sama sehingga label, hint, galat, dan fokus selalu konsisten.
 * Batas panjang dialirkan pemanggil dari sumber tunggalnya (mis.
 * SITE_CONFIG_LIMITS) — tidak ada angka lokal di sini.
 */

type FieldMeta = { label: string; hint?: string; error?: string };

export function TextField({
  label,
  hint,
  error,
  ...props
}: ComponentPropsWithRef<"input"> & FieldMeta) {
  return (
    <Field label={label} htmlFor={props.id} hint={hint} error={error}>
      <Input aria-invalid={error ? true : undefined} {...props} />
    </Field>
  );
}

export function TextAreaField({
  label,
  hint,
  error,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & FieldMeta) {
  return (
    <Field label={label} htmlFor={props.id} hint={hint} error={error}>
      <Textarea aria-invalid={error ? true : undefined} {...props} />
    </Field>
  );
}

/** Password dengan tombol tampil/sembunyi dan penanda Caps Lock, berbingkai field. */
export function PasswordField({
  label,
  hint,
  error,
  id,
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & FieldMeta & { id: string }) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <div className={fieldClass("within", "flex h-11 items-center rounded-2xl pl-4 pr-1.5")}>
        <PasswordInput
          id={id}
          aria-invalid={error ? true : undefined}
          className="placeholder:text-muted bg-transparent text-base outline-hidden sm:text-subhead"
          {...props}
        />
      </div>
    </Field>
  );
}

export function SelectField({
  label,
  hint,
  error,
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  disabled,
  options,
  className,
}: FieldMeta & {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (next: string) => void;
  disabled?: boolean;
  options: ReadonlyArray<{ value: string; label: string }>;
  className?: string;
}) {
  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <LiquidSelect
        id={id}
        name={name}
        value={value}
        defaultValue={defaultValue ?? options[0]?.value ?? ""}
        onChange={onValueChange}
        disabled={disabled}
        ariaLabel={label}
        options={options}
        className={className}
      />
    </Field>
  );
}

/**
 * Pemilih kategori Liquid Glass (`LiquidPillScrubber`) untuk form admin
 * (Edit Media & Editor Blog) agar 100% seragam dengan pemilih Kategori di `/buat`
 * sekaligus mengirim nilai lewat `<input type="hidden">` & memicu pelacak dirty.
 */
export function CategoryField({
  label,
  hint,
  error,
  id,
  name,
  defaultValue = "",
  options,
}: FieldMeta & {
  id?: string;
  name: string;
  defaultValue?: string;
  options: ReadonlyArray<{ value: string; label: string }>;
}) {
  const [value, setValue] = useState(defaultValue);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <input ref={inputRef} id={id} type="hidden" name={name} value={value} />
      <LiquidPillScrubber
        scrollable
        role="radiogroup"
        size="sm"
        ariaLabel={label}
        value={value}
        onChange={(next) => {
          setValue(next);
          notifyFormChange(inputRef.current);
        }}
        options={options.map((opt) => ({
          value: opt.value,
          label: opt.label,
        }))}
      />
    </Field>
  );
}

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

/**
 * Warna: swatch (pemilih native), kode hex yang bisa diketik/ditempel, dan
 * palet cepat. Nilai yang dikirim ada di input tersembunyi `name`, sehingga
 * kode hex setengah jadi tidak pernah terkirim.
 */
export function ColorField({
  label,
  hint,
  error,
  id,
  name,
  value: controlledValue,
  defaultValue,
  presets = [],
  onValueChange,
}: FieldMeta & {
  id: string;
  name: string;
  value?: string;
  defaultValue: string;
  presets?: readonly string[];
  onValueChange?: (hex: string) => void;
}) {
  const [internalValue, setInternalValue] = useState(defaultValue.toLowerCase());
  const value = controlledValue ? controlledValue.toLowerCase() : internalValue;
  const [draft, setDraft] = useState(value);
  const [prevControlled, setPrevControlled] = useState(controlledValue?.toLowerCase());
  const hiddenRef = useRef<HTMLInputElement>(null);

  if (controlledValue && controlledValue.toLowerCase() !== prevControlled) {
    const normalized = controlledValue.toLowerCase();
    setPrevControlled(normalized);
    setDraft(normalized);
  }

  function commit(next: string, notify = true) {
    const hex = next.toLowerCase();
    setInternalValue(hex);
    setDraft(hex);
    onValueChange?.(hex);
    if (notify) notifyFormChange(hiddenRef.current);
  }

  return (
    <Field label={label} htmlFor={id} hint={hint} error={error}>
      <input ref={hiddenRef} type="hidden" name={name} value={value} />
      <div className={fieldClass("within", "flex h-11 items-center gap-2.5 rounded-2xl pl-1.5 pr-3")}>
        <span
          className="gloss relative size-8 shrink-0 overflow-hidden rounded-xl shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]"
          style={{ backgroundColor: value }}
        >
          <input
            type="color"
            value={value}
            onChange={(event) => commit(event.target.value, false)}
            aria-label={`Pemilih ${label.toLocaleLowerCase()}`}
            className="absolute inset-0 size-full cursor-pointer opacity-0"
          />
        </span>
        <input
          id={id}
          value={draft}
          maxLength={7}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            const next = event.target.value.trim();
            setDraft(next);
            if (HEX_PATTERN.test(next)) {
              setInternalValue(next.toLowerCase());
              onValueChange?.(next.toLowerCase());
            }
          }}
          onBlur={() => setDraft(value)}
          className="min-w-0 flex-1 bg-transparent font-mono text-base uppercase outline-hidden sm:text-sm"
        />
      </div>
      {presets.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label={`Palet ${label.toLocaleLowerCase()}`}>
          {presets.map((preset) => {
            const active = preset.toLowerCase() === value;
            return (
              <button
                key={preset}
                type="button"
                onClick={() => commit(preset)}
                aria-label={`Pakai ${preset}`}
                aria-pressed={active}
                className={cn(
                  "gloss motion-pressable grid size-7 place-items-center rounded-full shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)] transition",
                  active && "ring-foreground ring-offset-bg ring-2 ring-offset-2",
                )}
                style={{ backgroundColor: preset }}
              >
                {active && <Check className="size-3.5 text-white drop-shadow" aria-hidden="true" />}
              </button>
            );
          })}
        </div>
      )}
    </Field>
  );
}

/**
 * Baris sakelar ala Pengaturan antarmuka modern di dalam form. Switch berupa <button>,
 * jadi nilainya dibawa input tersembunyi dan perubahan diumumkan ke pelacak
 * "belum disimpan" lewat notifyFormChange.
 */
export function SwitchField({
  name,
  title,
  description,
  defaultChecked,
  onCheckedChange,
  icon,
}: {
  name: string;
  title: string;
  description?: ReactNode;
  defaultChecked: boolean;
  onCheckedChange?: (checked: boolean) => void;
  icon?: ReactNode;
}) {
  const [checked, setChecked] = useState(defaultChecked);
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <div className="glass-well flex min-h-15 items-center gap-3.5 rounded-2xl p-3.5">
      <input ref={inputRef} type="hidden" name={name} value={checked ? "on" : ""} />
      {icon && (
        <span className="glass-pill-subtle text-muted grid size-10 shrink-0 place-items-center rounded-xl">
          {icon}
        </span>
      )}
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">{title}</p>
        {description && (
          <p className="text-muted mt-0.5 text-xs leading-relaxed">{description}</p>
        )}
      </div>
      <Switch
        checked={checked}
        label={title}
        onChange={(next) => {
          setChecked(next);
          onCheckedChange?.(next);
          notifyFormChange(inputRef.current);
        }}
      />
    </div>
  );
}

/**
 * Kartu pilihan: centang (izin fitur) atau pilih-satu `type="radio"`
 * (status artikel). Nilai dibaca dari FormData seperti input biasa.
 */
export function ChoiceChip({
  name,
  label,
  description,
  defaultChecked,
  icon,
  type = "checkbox",
  value,
}: {
  name: string;
  label: string;
  description?: string;
  defaultChecked?: boolean;
  icon?: ReactNode;
  type?: "checkbox" | "radio";
  value?: string;
}) {
  return (
    <label className="glass-well motion-pressable group/choice flex min-h-14 cursor-pointer items-center gap-2.5 rounded-2xl p-3 transition-colors hover:bg-white/22 has-checked:border-primary/45 has-checked:bg-primary/10 has-checked:shadow-[inset_0_1px_0_rgb(255_255_255/0.65)] dark:hover:bg-white/10 dark:has-checked:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]">
      <input
        type={type}
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="peer sr-only"
      />
      {icon && (
        <span className="text-muted group-has-checked/choice:text-primary-readable shrink-0">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        {description && (
          <span className="text-muted block text-caption1 leading-snug">{description}</span>
        )}
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "border-border/80 bg-white/75 group-has-checked/choice:gloss group-has-checked/choice:bg-primary group-has-checked/choice:border-primary grid size-5 shrink-0 place-items-center border text-white transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-primary-readable dark:bg-white/10",
          type === "radio" ? "rounded-full" : "rounded-md",
        )}
      >
        <Check className="size-3.5 opacity-0 transition-opacity group-has-checked/choice:opacity-100" />
      </span>
    </label>
  );
}

/**
 * Kartu bagian form: ikon tone, judul, deskripsi, lalu isi. Dipakai tab
 * Pengaturan dan editor artikel.
 */
export function FormSection({
  id,
  title,
  description,
  icon,
  children,
  className,
}: {
  id?: string;
  title: string;
  description?: string;
  icon?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={id ? `${id}-title` : undefined}
      className={cn(
        "glass-card relative scroll-mt-[calc(var(--island-bottom)+1.5rem)] overflow-hidden rounded-card",
        className,
      )}
    >
      <header className="flex items-start gap-3 border-b border-white/40 px-5 py-4 dark:border-white/10">
        {icon && (
          <span className="glass-well text-primary-readable grid size-10 shrink-0 place-items-center rounded-2xl">
            {icon}
          </span>
        )}
        <div className="min-w-0">
          <h2 id={id ? `${id}-title` : undefined} className="font-display text-lg font-bold">
            {title}
          </h2>
          {description && (
            <p className="text-muted mt-0.5 text-sm leading-relaxed">{description}</p>
          )}
        </div>
      </header>
      <div className="space-y-5 p-5">{children}</div>
    </section>
  );
}

/** Sub-judul pemisah di dalam FormSection. */
export function FieldGroup({
  title,
  description,
  children,
  className,
}: {
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("space-y-4 border-t border-white/40 pt-5 dark:border-white/10", className)}>
      <div>
        <p className="text-sm font-semibold">{title}</p>
        {description && <p className="text-muted mt-0.5 text-xs leading-relaxed">{description}</p>}
      </div>
      {children}
    </div>
  );
}
