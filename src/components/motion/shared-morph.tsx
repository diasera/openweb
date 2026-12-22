import { ViewTransition, type ReactNode } from "react";

/** Perpindahan dengan geseran tidak di-morph: fotonya sudah berada di tempat tujuan. */
const SHARE_MOTION = { default: "morph", swipe: "none" };

/**
 * Pusat morph elemen bersama antar rute berbasis React 19.3 `<ViewTransition>`.
 * `default="none"` menahan animasi pada transisi lain yang tidak berkaitan,
 * sedangkan kelas `morph` memicu kurva pegas + blur optik hanya ketika ada
 * pasangan elemen bernama sama di rute asal dan rute tujuan.
 */
export function SharedMorph({
  name,
  enabled = true,
  children,
}: {
  name: string;
  enabled?: boolean;
  children: ReactNode;
}) {
  if (!enabled) return children;
  return (
    <ViewTransition name={name} share={SHARE_MOTION} default="none">
      {children}
    </ViewTransition>
  );
}
