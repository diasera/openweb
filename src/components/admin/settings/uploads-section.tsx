"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, ExternalLink, ImageUp, KeyRound } from "lucide-react";
import { saveUploadKey } from "@/app/profil/(admin)/setting/actions";
import { Button, buttonClass } from "@/components/ui/button";
import { LiquidBanner } from "@/components/ui/liquid-banner";
import { useFormDirty } from "@/lib/hooks/use-form-dirty";
import { FormSection, PasswordField } from "../form-controls";
import { useAdminFormAction } from "../use-admin-form-action";

export interface UploadSettings {
  /** Dari mana kuncinya; `null` = belum dipasang. */
  source: "environment" | "panel" | null;
  /** Halaman dasbor tempat kuncinya dibuat. */
  keysPage: string;
}

/** Tab Unggahan: kunci yang mengizinkan situs menyimpan foto, video, dan lagu. */
export function UploadsSection({
  uploads: { source, keysPage },
  onDirtyChange,
}: {
  uploads: UploadSettings;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const { dirty, setDirty } = useFormDirty(formRef);
  const { onSubmit, pending } = useAdminFormAction({
    action: saveUploadKey,
    successMessage: "Unggahan aktif",
    successDescription: "Foto, video, dan lagu sudah bisa dikirim.",
    requestErrorMessage: "Koneksi terputus saat menyimpan kunci. Coba lagi.",
    onSuccess: (form) => {
      form.reset();
      setDirty(false);
    },
  });
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  return (
    <FormSection
      id="unggahan"
      title="Unggahan foto, video, dan lagu"
      description="Berkasnya disimpan di Supabase Storage, yang meminta kunci tersendiri. Cukup dipasang sekali."
      icon={<ImageUp className="size-5" />}
    >
      {source && (
        <LiquidBanner tone="success" icon={<CheckCircle2 className="size-5" aria-hidden="true" />}>
          <p className="font-semibold">Unggahan aktif</p>
          <p className="text-muted mt-0.5">
            {source === "panel"
              ? "Untuk mengganti kuncinya, tempel yang baru di bawah. Kunci yang tersimpan tidak pernah ditampilkan lagi."
              : "Kuncinya diatur lewat SUPABASE_SECRET_KEY di environment, jadi tidak bisa diganti di sini."}
          </p>
        </LiquidBanner>
      )}
      {source !== "environment" && (
        <form ref={formRef} onSubmit={onSubmit} className="space-y-4">
          <ol className="text-muted list-decimal space-y-1.5 pl-5 text-sm">
            <li>Buka halaman kunci di dasbor Supabase.</li>
            <li>
              Buat satu <strong className="text-foreground">Secret key</strong>, lalu salin nilainya.
            </li>
            <li>Tempel di sini, lalu simpan.</li>
          </ol>
          <a
            href={keysPage}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            <ExternalLink className="size-4" aria-hidden="true" />
            Buka halaman kunci
          </a>
          <PasswordField
            label="Secret key"
            id="storage_key"
            name="storage_key"
            required
            maxLength={200}
            placeholder="sb_secret_…"
            autoComplete="off"
            spellCheck={false}
            hint="Hanya dipakai server. Jangan dibagikan ke siapa pun."
          />
          <Button type="submit" pending={pending} icon={<KeyRound className="size-4" aria-hidden="true" />}>
            {source ? "Ganti kunci" : "Aktifkan unggahan"}
          </Button>
        </form>
      )}
    </FormSection>
  );
}
