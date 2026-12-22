"use client";

import { useEffect, useEffectEvent } from "react";
import { isTypingTarget } from "@/lib/utils/dom";

/** Kontrol yang memakai panah untuk dirinya sendiri, termasuk isi dialog. */
const OWN_ARROWS = "video, audio, dialog, [role='dialog'], [role='menu'], [role='slider']";

/**
 * Panah ← → di mana pun di halaman, tanpa harus memfokuskan rel gesernya dulu.
 * Mengalah pada kolom ketik, dialog, dan kontrol yang sudah menangani panahnya.
 */
export function useArrowKeys(onStep: (direction: 1 | -1) => void) {
  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    const { target } = event;
    if (isTypingTarget(target)) return;
    if (target instanceof Element && target.closest(OWN_ARROWS)) return;
    event.preventDefault();
    onStep(event.key === "ArrowRight" ? 1 : -1);
  });

  useEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);
}
