"use client";

import { useEffect, useRef, useState } from "react";
import { animate, useInView } from "motion/react";

const ID_NUMBER = new Intl.NumberFormat("id-ID");

/**
 * Angka beranimasi saat masuk viewport (useInView + Motion animate) dengan
 * pemisah ribuan locale Indonesia & tabular-nums. Nilai akhir selalu ada di
 * SSR/HTML dan langsung tampil tanpa animasi bila prefers-reduced-motion aktif.
 */
export function CountUp({ value }: { value: number }) {
  const target = Number.isFinite(value) ? Math.max(0, Math.trunc(value)) : 0;
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: "some" });
  const [display, setDisplay] = useState(target);
  const animatedRef = useRef(false);

  useEffect(() => {
    if (!inView || animatedRef.current || target === 0) return;
    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      animatedRef.current = true;
      return;
    }
    animatedRef.current = true;
    const controls = animate(0, target, {
      duration: Math.min(1.15, 0.55 + Math.log10(target + 10) * 0.22),
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
  }, [inView, target]);

  return (
    <span ref={ref} className="tabular-nums">
      <span className="sr-only">{ID_NUMBER.format(target)}</span>
      <span aria-hidden="true">{ID_NUMBER.format(display)}</span>
    </span>
  );
}
