import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";
import type { AuthState } from "@/lib/auth/actions";
import { Button } from "@/components/ui/button";
import { LiquidBanner } from "@/components/ui/liquid-banner";
import { cn } from "@/lib/utils/cn";
import styles from "./auth-gate.module.css";

/**
 * Cangkang form gerbang Auth (login & setup owner): field dari pemanggil,
 * lalu pesan galat dan tombol kirim yang sama. Galat disembunyikan selama
 * pending sehingga galat berikutnya (meski teksnya sama) dipasang ulang:
 * form bergetar lagi dan role="alert" diumumkan lagi oleh pembaca layar.
 */
export function AuthForm({
  action,
  state,
  pending,
  submitLabel,
  pendingLabel,
  children,
}: {
  action: (formData: FormData) => void;
  state: AuthState;
  pending: boolean;
  submitLabel: string;
  pendingLabel: string;
  children: ReactNode;
}) {
  const error = pending ? undefined : state.error;

  return (
    <form action={action} className={cn("space-y-5", error && styles.shake)}>
      {children}

      {error && (
        <LiquidBanner
          tone="danger"
          role="alert"
          icon={<CircleAlert className="size-4" aria-hidden="true" />}
          className="animate-fade-in text-footnote font-medium"
        >
          {error}
        </LiquidBanner>
      )}

      <Button
        type="submit"
        size="lg"
        pending={pending}
        className="motion-sheen relative w-full overflow-hidden"
      >
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
