"use client";

import {
  useEffect,
  useEffectEvent,
  useState,
  type ComponentType,
  type ReactNode,
} from "react";
import { catchError, type ErrorInfo } from "next/error";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";

interface OnDemandProps {
  /** Untuk bagian yang dibuka pengguna: tutup lagi. Alasannya tampil di kapsul atas. */
  onLoadFailed?: () => void;
  /** Untuk hiasan: penggantinya. Tanpa keduanya, tampil pesan dengan tombol coba lagi. */
  whenFailed?: ReactNode;
}

const PartBoundary = catchError(function PartFailed(
  { onFailed, substitute }: { onFailed: () => void; substitute: ReactNode },
  { reset }: ErrorInfo,
) {
  const report = useEffectEvent(onFailed);
  useEffect(() => report(), []);

  if (substitute !== undefined) return substitute;
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <p className="text-muted max-w-xs text-sm text-balance">
        Bagian ini belum bisa dimuat. Periksa koneksi lalu coba lagi.
      </p>
      <Button variant="outline" size="sm" onClick={reset}>
        Coba lagi
      </Button>
    </div>
  );
});

/**
 * Pembungkus wajib untuk setiap `dynamic()`, yaitu komponen yang baru diunduh
 * saat dipakai. Tanpa ini, satu unduhan yang gagal mengganti seluruh halaman
 * dengan layar galat dan isian pengguna hilang, misalnya saat HP sekejap
 * offline atau versi situs baru saja berganti.
 *
 * `create` dipanggil lagi setelah gagal, karena React mengingat unduhan yang
 * gagal sampai halamannya dimuat ulang.
 */
export function onDemand<Props extends object>(create: () => ComponentType<Props>) {
  let latest = create();

  return function OnDemand({ onLoadFailed, whenFailed, ...props }: Props & OnDemandProps) {
    const [Part, setPart] = useState(() => latest);
    const { toast } = useToast();

    function handleFailure() {
      latest = create();
      setPart(() => latest);
      if (!onLoadFailed) return;
      toast.error("Belum bisa dibuka", {
        description: "Periksa koneksi lalu coba lagi. Bila tetap gagal, muat ulang halaman.",
      });
      onLoadFailed();
    }

    return (
      <PartBoundary onFailed={handleFailure} substitute={onLoadFailed ? null : whenFailed}>
        <Part {...(props as unknown as Props)} />
      </PartBoundary>
    );
  };
}
