"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RefreshCw } from "lucide-react";
import { buttonClass } from "@/components/ui/button";

/** Tombol muat ulang nyata + pemulihan otomatis saat sambungan jaringan kembali. */
export function OfflineRetryAction() {
  const [online, setOnline] = useState(false);

  useEffect(() => {
    const onOnline = () => {
      setOnline(true);
      window.location.reload();
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  return (
    <div className="mt-6 flex flex-col gap-2">
      <button
        type="button"
        onClick={() => window.location.reload()}
        className={buttonClass({ className: "w-full" })}
      >
        <RefreshCw className="size-4" aria-hidden="true" />
        {online ? "Menghubungkan ulang…" : "Coba lagi"}
      </button>
      <Link
        href="/"
        className={buttonClass({ variant: "secondary", className: "w-full" })}
      >
        Kembali ke Beranda
      </Link>
    </div>
  );
}
