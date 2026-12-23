"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { Gem } from "lucide-react";
import { onDemand } from "@/components/ui/on-demand";
import { useGraphics } from "./graphics-provider";

/**
 * Titik muat malas terpusat untuk seluruh panggung 3D (Pola Sarang Laba-Laba):
 * Menjaga bundle SSR/LCP awal bebas dari `three` sehingga muat halaman pertama
 * tetap kilat, lalu memuat mesin 3D secara asinkron di klien. Yang gagal
 * diunduh diganti tampilan ringannya, sama seperti di mode hemat.
 */

const HeroGlassStage3DDynamic = onDemand(() =>
  dynamic(() => import("./hero-glass-stage-3d").then((mod) => mod.HeroGlassStage3D), {
    ssr: false,
  }),
);

/** Tunda dekorasi sampai latar desktop berhasil melukis frame pertama. */
export function LazyHeroGlassStage3D({ className }: { className?: string }) {
  const { backdropReady } = useGraphics();
  if (!backdropReady) return null;
  return <HeroGlassStage3DDynamic className={className} whenFailed={null} />;
}

const PrismaticStage = onDemand(() =>
  dynamic(() => import("./prismatic-stage-3d").then((mod) => mod.PrismaticStage3D), {
    ssr: false,
  }),
);

export function LazyPrismaticStage3D(props: ComponentProps<typeof PrismaticStage>) {
  return useGraphics().enabled ? <PrismaticStage {...props} whenFailed={null} /> : null;
}

const MemberPass = onDemand(() =>
  dynamic(() => import("./member-pass-3d").then((mod) => mod.MemberPass3D), { ssr: false }),
);

export function LazyMemberPass3D(props: ComponentProps<typeof MemberPass>) {
  return useGraphics().enabled ? (
    <MemberPass {...props} whenFailed={props.fallback} />
  ) : (
    props.fallback
  );
}

const WrappedCrystal = onDemand(() =>
  dynamic(() => import("./wrapped-crystal-3d").then((mod) => mod.WrappedCrystal3D), {
    ssr: false,
  }),
);

const LIGHT_CRYSTAL = (
  <div className="grid h-full place-items-center" aria-hidden="true">
    <Gem className="size-2/3 text-white/90" strokeWidth={1.25} />
  </div>
);

export function LazyWrappedCrystal3D(props: ComponentProps<typeof WrappedCrystal>) {
  return useGraphics().enabled ? (
    <WrappedCrystal {...props} whenFailed={LIGHT_CRYSTAL} />
  ) : (
    LIGHT_CRYSTAL
  );
}

export const LazySpatialGallery3D = onDemand(() =>
  dynamic(() => import("./spatial-gallery").then((mod) => mod.SpatialGallery), { ssr: false }),
);

export const LazyGalleryStage = onDemand(() =>
  dynamic(() => import("./spatial-gallery-3d").then((mod) => mod.SpatialGallery3D), {
    ssr: false,
  }),
);
