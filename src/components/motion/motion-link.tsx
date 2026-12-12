"use client";

import type { Route } from "next";
import Link from "next/link";
import type { ComponentProps, MouseEvent } from "react";
import { useAppMotion } from "./motion-context";

type MotionLinkProps = Omit<ComponentProps<typeof Link>, "href" | "onClick"> & {
  href: Route | (string & {});
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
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

/** Link Next.js dengan progressive View Transition dan fallback normal. */
export function MotionLink({ href, onClick, ...props }: MotionLinkProps) {
  const { navigate } = useAppMotion();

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

  return <Link href={href as Route} onClick={handleClick} {...props} />;
}

