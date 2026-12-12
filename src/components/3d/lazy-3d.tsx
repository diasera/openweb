"use client";

import dynamic from "next/dynamic";
import type { ComponentProps } from "react";
import { Gem } from "lucide-react";
import { useGraphics } from "./graphics-provider";

/**
 * Titik muat malas terpusat untuk seluruh panggung 3D (Pola Sarang Laba-Laba):
 * Menjaga bundle SSR/LCP awal bebas dari `three` sehingga muat halaman pertama
 * tetap kilat, lalu memuat mesin 3D secara asinkron di klien.
 */

const HeroGlassStage3DDynamic = dynamic(
  () =>
    import("./hero-glass-stage-3d").then((mod) => mod.HeroGlassStage3D),
  { ssr: false },
);

/** Tunda dekorasi sampai latar desktop berhasil melukis frame pertama. */
export function LazyHeroGlassStage3D({ className }: { className?: string }) {
  const { backdropReady } = useGraphics();
  if (!backdropReady) return null;
  return <HeroGlassStage3DDynamic className={className} />;
}

const PrismaticStage = dynamic(
  () =>
    import("./prismatic-stage-3d").then((mod) => mod.PrismaticStage3D),
  { ssr: false },
);

export function LazyPrismaticStage3D(props: ComponentProps<typeof PrismaticStage>) {
  return useGraphics().enabled ? <PrismaticStage {...props} /> : null;
}

const MemberPass = dynamic(
  () => import("./member-pass-3d").then((mod) => mod.MemberPass3D),
  { ssr: false },
);

export function LazyMemberPass3D(props: ComponentProps<typeof MemberPass>) {
  return useGraphics().enabled ? <MemberPass {...props} /> : props.fallback;
}

const Emblem = dynamic(
  () => import("./emblem-3d").then((mod) => mod.Emblem3D),
  { ssr: false },
);

export function LazyEmblem3D(props: ComponentProps<typeof Emblem>) {
  return useGraphics().enabled ? <Emblem {...props} /> : props.fallback;
}

const WrappedCrystal = dynamic(
  () => import("./wrapped-crystal-3d").then((mod) => mod.WrappedCrystal3D),
  { ssr: false },
);

export function LazyWrappedCrystal3D(props: ComponentProps<typeof WrappedCrystal>) {
  return useGraphics().enabled ? (
    <WrappedCrystal {...props} />
  ) : (
    <div className="grid h-full place-items-center" aria-hidden="true">
      <Gem className="size-2/3 text-white/90" strokeWidth={1.25} />
    </div>
  );
}

export const LazySpatialGallery3D = dynamic(
  () => import("./spatial-gallery").then((mod) => mod.SpatialGallery),
  { ssr: false },
);

export const LazyGalleryStage = dynamic(
  () =>
    import("./spatial-gallery-3d").then((mod) => mod.SpatialGallery3D),
  { ssr: false },
);
