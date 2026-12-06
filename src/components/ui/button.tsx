import type { ComponentPropsWithRef, ReactNode } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils/cn";

/**
 * Tombol iOS (pill). Varian & ukuran didefinisikan sekali di sini lalu dipakai
 * ulang seluruh aplikasi (pola sarang laba-laba).
 */
type Variant =
  | "primary"
  | "secondary"
  | "dark"
  | "outline"
  | "ghost"
  | "glass"
  | "danger";
type Size = "sm" | "md" | "lg";

const VARIANTS: Record<Variant, string> = {
  primary: "gloss bg-primary text-primary-foreground hover:brightness-105",
  // Tombol sekunder & outline memakai Liquid Glass bening dengan rim Fresnel.
  secondary: "glass-button text-foreground",
  dark: "bg-foreground text-bg shadow-soft hover:opacity-90",
  outline: "glass-button text-foreground",
  ghost: "text-foreground hover:bg-foreground/6",
  // Kaca adaptif tema (bukan putih hardcoded) supaya bagus di light & dark.
  glass: "glass-button text-foreground",
  // Aksi destruktif ala iOS: teks merah di atas kaca tint merah.
  danger:
    "border border-danger/25 bg-danger/12 text-danger backdrop-blur-md hover:bg-danger/20",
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
    "inline-flex select-none items-center justify-center gap-2 rounded-full font-medium",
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
