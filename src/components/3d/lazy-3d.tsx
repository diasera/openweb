"use client";

import dynamic from "next/dynamic";

/**
 * Titik muat malas terpusat untuk seluruh panggung 3D (Pola Sarang Laba-Laba):
 * Menjaga bundle SSR/LCP awal bebas dari `three` sehingga muat halaman pertama
 * tetap kilat, lalu memuat mesin 3D secara asinkron di klien.
 */

export const LazyBackdropSculptures3D = dynamic(
  () =>
    import("./backdrop-sculptures-3d").then(
      (mod) => mod.BackdropSculptures3D,
    ),
  { ssr: false },
);

export const LazyHeroGlassStage3D = dynamic(
  () =>
    import("./hero-glass-stage-3d").then((mod) => mod.HeroGlassStage3D),
  { ssr: false },
);

export const LazyPrismaticStage3D = dynamic(
  () =>
    import("./prismatic-stage-3d").then((mod) => mod.PrismaticStage3D),
  { ssr: false },
);

export const LazyMemberPass3D = dynamic(
  () => import("./member-pass-3d").then((mod) => mod.MemberPass3D),
  { ssr: false },
);

export const LazyEmblem3D = dynamic(
  () => import("./emblem-3d").then((mod) => mod.Emblem3D),
  { ssr: false },
);

export const LazyWrappedCrystal3D = dynamic(
  () => import("./wrapped-crystal-3d").then((mod) => mod.WrappedCrystal3D),
  { ssr: false },
);

export const LazySpatialGallery3D = dynamic(
  () =>
    import("./spatial-gallery-3d").then((mod) => mod.SpatialGallery3D),
  { ssr: false },
);
