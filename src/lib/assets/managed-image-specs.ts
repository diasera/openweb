import { STORAGE_BUCKETS, type AdminFeature } from "@/lib/constants";
import type { PhotoEditorProfileId } from "@/lib/media-editor/profiles";

export interface ManagedImageSpec {
  bucket: string;
  prefix: string;
  feature: AdminFeature;
}

/**
 * Satu sumber kebenaran untuk seluruh aset gambar admin yang memiliki siklus
 * hidup di database (dipakai bersama oleh client upload, signer, finalizer,
 * dan garbage collector storage — Pola Sarang Laba-Laba).
 */
export const MANAGED_IMAGE_SPECS = {
  "site-hero": {
    bucket: STORAGE_BUCKETS.site,
    prefix: "hero-",
    feature: "setting",
  },
  "site-logo": {
    bucket: STORAGE_BUCKETS.site,
    prefix: "logo-",
    feature: "setting",
  },
  "site-favicon": {
    bucket: STORAGE_BUCKETS.site,
    prefix: "favicon-",
    feature: "setting",
  },
  "site-seo": {
    bucket: STORAGE_BUCKETS.site,
    prefix: "seo-",
    feature: "setting",
  },
  "member-photo": {
    bucket: STORAGE_BUCKETS.members,
    prefix: "",
    feature: "anggota",
  },
  "blog-cover": {
    bucket: STORAGE_BUCKETS.blog,
    prefix: "cover-",
    feature: "blog",
  },
  "blog-inline": {
    bucket: STORAGE_BUCKETS.blog,
    prefix: "in-",
    feature: "blog",
  },
} as const satisfies Record<string, ManagedImageSpec>;

export type ManagedImageKind = keyof typeof MANAGED_IMAGE_SPECS;

export const MANAGED_IMAGE_KINDS = Object.keys(
  MANAGED_IMAGE_SPECS,
) as readonly ManagedImageKind[];

export function isManagedImageKind(value: unknown): value is ManagedImageKind {
  return (
    typeof value === "string" &&
    Object.prototype.hasOwnProperty.call(MANAGED_IMAGE_SPECS, value)
  );
}

/** Pemetaan otomatis profil ImageField/PhotoEditor ke jenis unggahan terkelola. */
export const PROFILE_TO_MANAGED_IMAGE_KIND: Partial<
  Record<PhotoEditorProfileId, ManagedImageKind>
> = {
  "site-hero": "site-hero",
  "site-logo": "site-logo",
  "site-favicon": "site-favicon",
  "site-seo": "site-seo",
  "member-avatar": "member-photo",
  "blog-cover": "blog-cover",
  "article-image": "blog-inline",
};
