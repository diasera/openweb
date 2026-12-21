"use client";

import { useCallback } from "react";
import { Share } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { useToast } from "@/components/ui/toast";

/**
 * Satu pintu berbagi tautan: lembar bagikan perangkat (Web Share API), atau
 * salin tautan bila tidak tersedia. Dipakai tombol Bagikan dan menu aksi
 * halaman di kapsul atas.
 */
export function useShareLink() {
  const { toast } = useToast();

  return useCallback(
    async ({ title, href }: { title?: string; href?: string }) => {
      const url = href
        ? new URL(href, window.location.origin).toString()
        : window.location.href;
      if (navigator.share) {
        try {
          await navigator.share({ title, url });
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === "AbortError") return;
        }
      }
      try {
        if (!navigator.clipboard?.writeText) {
          throw new Error("Clipboard tidak tersedia");
        }
        await navigator.clipboard.writeText(url);
        toast.success("Tautan disalin");
      } catch {
        toast.error("Tautan tidak dapat disalin");
      }
    },
    [toast],
  );
}

/** Tombol Bagikan untuk halaman detail, album, agenda, dan Kilas Balik. */
export function ShareButton({
  title,
  href,
  variant = "icon",
  label = "Bagikan",
}: {
  title?: string;
  href?: string;
  variant?: "icon" | "outlineSm";
  label?: string;
}) {
  const shareLink = useShareLink();
  const share = () => void shareLink({ title, href });

  if (variant === "outlineSm") {
    return (
      <button
        type="button"
        onClick={share}
        aria-label={title ? `${label}: ${title}` : label}
        className={buttonClass({ variant: "outline", size: "sm" })}
      >
        <Share className="h-3.5 w-3.5" aria-hidden="true" />
        {label}
      </button>
    );
  }

  return (
    <IconButton onClick={share} aria-label={label}>
      <Share className="h-5 w-5" aria-hidden="true" />
    </IconButton>
  );
}
