"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils/cn";
import { useAppMotion } from "./motion-context";
import type { RouteMotionKind } from "./route-motion";

export function MotionPage({
  children,
  className,
  navigationReady = true,
  profile,
}: {
  children: ReactNode;
  className?: string;
  navigationReady?: boolean;
  profile?: RouteMotionKind;
}) {
  const { markPageReady, registerHydratedRoot, pathname, transition } = useAppMotion();
  const rootRef = useRef<HTMLDivElement>(null);
  const [instancePath] = useState(pathname);
  // Dikunci saat dipasang: navigasi berikutnya mengubah `transition`, dan halaman
  // yang akan ditinggalkan dulu ikut memutar animasi masuknya lagi (berkedip).
  const [entryMotion] = useState(transition);
  const current = instancePath === pathname;

  useLayoutEffect(() => {
    if (current && navigationReady) markPageReady(instancePath);
  }, [current, instancePath, markPageReady, navigationReady]);

  // Daftarkan kontainer halaman sebagai terhidrasi hanya SETELAH React selesai
  // commit/hidrasi seluruh subtree agar useDepthPointer tidak pernah memutasi
  // atribut DOM sebelum hidrasi selesai.
  useEffect(() => {
    const node = rootRef.current;
    if (!node) return;
    return registerHydratedRoot(node);
  }, [registerHydratedRoot]);

  return (
    <div
      ref={rootRef}
      className={cn("route-motion", className)}
      data-current={current}
      data-motion={current ? (profile ?? entryMotion) : "initial"}
      data-route-path={instancePath}
    >
      {children}
    </div>
  );
}
