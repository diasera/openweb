"use client";

import { useCallback, useSyncExternalStore, type MouseEvent } from "react";
import { Sun, Moon } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { cn } from "@/lib/utils/cn";
import { STORAGE_KEYS, writeStorage } from "@/lib/utils/storage";

/**
 * Kelas `dark` di <html> (dipasang ThemeScript sebelum hidrasi) adalah satu-
 * satunya sumber kebenaran; setiap tombol tema berlangganan perubahannya.
 */
function subscribeTheme(listener: () => void) {
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  return () => observer.disconnect();
}

function isDarkTheme() {
  return document.documentElement.classList.contains("dark");
}

type DocumentWithTransition = Document & {
  startViewTransition?: (update: () => void) => {
    ready?: Promise<void>;
    finished: Promise<void>;
  };
};

interface ThemeOrigin {
  x: number;
  y: number;
}

/** Titik pusat elemen yang baru dipakai (mis. sakelar), atau tengah layar. */
function focusedOrigin(): ThemeOrigin {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused !== document.body) {
    const rect = focused.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }
  return { x: window.innerWidth / 2, y: window.innerHeight / 2 };
}

/**
 * Satu pintu tema terang/gelap: tombol di panel cepat dan sakelar di Profil.
 * Pergantian memakai transisi radial dari `origin` bila perangkat mengizinkan.
 */
export function useThemeMode() {
  const dark = useSyncExternalStore(subscribeTheme, isDarkTheme, () => false);

  const setDark = useCallback((next: boolean, origin: ThemeOrigin = focusedOrigin()) => {
    if (next === isDarkTheme()) return;
    const apply = () => {
      const root = document.documentElement;
      root.classList.toggle("dark", next);
      root.dataset.theme = next ? "dark" : "light";
      writeStorage(STORAGE_KEYS.theme, next ? "dark" : "light");
    };

    const reduceMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const doc = document as DocumentWithTransition;
    if (
      reduceMotion ||
      doc.visibilityState !== "visible" ||
      typeof doc.startViewTransition !== "function"
    ) {
      apply();
      return;
    }

    const { x, y } = origin;
    const maxRadius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y),
    );
    const root = document.documentElement;
    root.style.setProperty("--theme-x", `${x}px`);
    root.style.setProperty("--theme-y", `${y}px`);
    root.style.setProperty("--theme-r", `${Math.ceil(maxRadius)}px`);
    root.setAttribute("data-theme-transition", "1");

    try {
      const transition = doc.startViewTransition(apply);
      void transition.ready?.catch(() => {});
      void transition.finished
        .catch(() => {})
        .finally(() => {
          root.removeAttribute("data-theme-transition");
        });
    } catch {
      apply();
      root.removeAttribute("data-theme-transition");
    }
  }, []);

  return { dark, setDark };
}

/** Tombol ganti tema terang/gelap dengan transisi radial dari titik klik. */
export function ThemeToggle({ className }: { className?: string }) {
  const { dark, setDark } = useThemeMode();

  function toggle(event: MouseEvent<HTMLButtonElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    setDark(!dark, {
      x: event.clientX || rect.left + rect.width / 2,
      y: event.clientY || rect.top + rect.height / 2,
    });
  }

  return (
    <IconButton
      onClick={toggle}
      aria-label={dark ? "Gunakan tema terang" : "Gunakan tema gelap"}
      aria-pressed={dark}
      title={dark ? "Tema terang" : "Tema gelap"}
      className={cn("motion-pressable", className)}
    >
      {dark ? (
        <Moon key="moon" className="symbol-morph-spin size-4.5" aria-hidden="true" />
      ) : (
        <Sun key="sun" className="symbol-morph-spin size-4.5" aria-hidden="true" />
      )}
    </IconButton>
  );
}
