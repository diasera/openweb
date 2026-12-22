"use client";

import type { Route } from "next";
import Link from "next/link";
import { useState, type ComponentProps, type MouseEvent } from "react";
import { useAppMotion } from "./motion-context";

type MotionLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onClick"> & {
  href: Route | (string & {});
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
  /**
   * Siapkan seluruh isi tujuan saat ada minat, bukan hanya kerangkanya. Untuk
   * halaman yang tersimpan (ISR) seperti Pin, sehingga morph-nya tidak terputus.
   */
  prepareFully?: boolean;
};

/** Pertahankan aksi bawaan peramban untuk tab baru, unduhan, dan klik khusus. */
export function isPlainLinkClick(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey &&
    event.currentTarget.target !== "_blank" &&
    !event.currentTarget.hasAttribute("download")
  );
}

/** Muat awal tujuan saat ada minat, bukan saat seluruh daftar masuk layar. */
export function MotionLink({
  href,
  onClick,
  onPointerEnter,
  onFocus,
  prefetch,
  prepareFully = false,
  ...props
}: MotionLinkProps) {
  const { navigate } = useAppMotion();
  const [intentHref, setIntentHref] = useState<string | null>(null);

  function prepareDestination() {
    if (prefetch !== undefined || document.documentElement.dataset.renderQuality === "lite") return;
    setIntentHref(href);
  }

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (!isPlainLinkClick(event)) return;

    let url: URL;
    try {
      url = new URL(href, window.location.href);
    } catch {
      return;
    }
    if (url.origin !== window.location.origin) return;

    event.preventDefault();
    navigate(href);
  }

  return (
    <Link
      {...props}
      href={href as Route}
      prefetch={
        prefetch === undefined ? (intentHref === href ? prepareFully || null : false) : prefetch
      }
      onClick={handleClick}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (!event.defaultPrevented && event.pointerType === "mouse") prepareDestination();
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (!event.defaultPrevented && event.currentTarget.matches(":focus-visible")) {
          prepareDestination();
        }
      }}
    />
  );
}

