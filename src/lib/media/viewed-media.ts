"use client";

import { useSyncExternalStore } from "react";
import type { MediaSlide } from "./slides";

/** Foto atau video yang sedang tampil di halaman Pin, untuk aksi di kapsul atas. */
interface ViewedMedia {
  type: MediaSlide["type"];
  /** Alamat yang langsung mengunduh berkas aslinya. */
  downloadHref: string;
}

let viewed: ViewedMedia | null = null;
const listeners = new Set<() => void>();

/** Dipanggil panggung tiap fotonya berganti; `null` saat halamannya ditinggal. */
export function setViewedMedia(next: ViewedMedia | null) {
  viewed = next;
  for (const notify of listeners) notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Kapsul atas berada di luar pohon halaman, jadi keduanya bertemu di sini. */
export function useViewedMedia(): ViewedMedia | null {
  return useSyncExternalStore(
    subscribe,
    () => viewed,
    () => null,
  );
}
