import type { ComponentPropsWithRef, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Tombol antarmuka modern (pill). Varian & ukuran didefinisikan sekali di sini lalu dipakai
 * ulang seluruh aplikasi (pola sarang laba-laba).
 */
type Variant =
  | "primary"
  | "secondary"
  | "dark"
  | "outline"
  | "ghost"
  | "glass"
  | "danger"
  | "danger-solid"
  | "success-solid";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "gloss bg-primary text-primary-foreground hover:brightness-105",
  // Tombol sekunder & outline memakai Liquid Glass bening dengan rim Fresnel.
  secondary: "glass-button text-foreground",
  dark: "gloss border border-white/15 bg-foreground text-bg shadow-soft hover:opacity-92",
  outline: "glass-button text-foreground",
  ghost:
    "text-foreground hover:bg-white/14 hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.62)] dark:hover:bg-white/10 dark:hover:shadow-[inset_0_1px_0_rgb(255_255_255/0.16)]",
  // Kaca adaptif tema (bukan putih hardcoded) supaya bagus di light & dark.
  glass: "glass-button text-foreground",
  // Aksi destruktif bergaya modern: teks merah di atas kaca tint merah bertepi spekular.
  danger:
    "border border-danger/28 bg-danger/12 text-danger shadow-[inset_0_1px_0_rgb(255_255_255/0.55)] backdrop-blur-md hover:bg-danger/20 dark:shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]",
  "danger-solid":
    "gloss border border-white/22 bg-tone-red text-white hover:brightness-105",
  "success-solid":
    "gloss border border-white/22 bg-tone-green text-white hover:brightness-105",
};

const SIZES: Record<Size, string> = {
  sm: "h-9 px-3.5 text-sm",
  md: "h-11 px-5 text-subhead",
  lg: "h-12 px-6 text-base",
};

export interface ButtonProps extends ComponentPropsWithRef<"button"> {
  variant?: Variant;
  size?: Size;
  /** Ikon di depan label; diganti spinner selama `pending`. */
  icon?: ReactNode;
  /**
   * Aksi sedang berjalan (simpan, kirim, masuk): tombol terkunci, spinner
   * tampil di slot ikon, dan aria-busy terpasang — satu sumber untuk semua
   * tombol, tidak ditulis ulang per form.
   */
  pending?: boolean;
}

/** Gaya tombol reusable untuk Link agar tidak membuat elemen interaktif bersarang. */
export function buttonClass({
  className,
  variant = "primary",
  size = "md",
}: Pick<ButtonProps, "className" | "variant" | "size"> = {}) {
  return cn(
    "relative inline-flex select-none items-center justify-center gap-2 rounded-full font-medium",
    "motion-pressable",
    "disabled:pointer-events-none disabled:opacity-50",
    VARIANTS[variant],
    SIZES[size],
    className,
  );
}

/** React 19: `ref` adalah prop biasa dan ikut diteruskan lewat spread. */
export function Button({
  className,
  variant = "primary",
  size = "md",
  icon,
  pending = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      className={buttonClass({ className, variant, size })}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      {...props}
    >
      {pending ? <LoaderCircle className="size-4 animate-spin" aria-hidden="true" /> : icon}
      {children}
    </button>
  );
}
