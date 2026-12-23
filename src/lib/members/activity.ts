import type { BlogPostRow, MediaRow } from "@/lib/db/rows";
import type { MemberActivityItem } from "./activity-shared";

export type { MemberActivityItem };

const ACTIVITY_LIMIT = 60;

export function mediaActivityItem(
  media: Pick<
    MediaRow,
    "id" | "type" | "title" | "caption" | "uploader_name" | "url" | "created_at"
  >,
): MemberActivityItem {
  return {
    kind: "media",
    id: media.id,
    href: `/pin/${media.id}`,
    title: media.title || media.caption || "Momen bersama",
    description: media.caption || media.uploader_name,
    occurredAt: media.created_at,
    mediaType: media.type,
    mediaUrl: media.url,
  };
}

export function blogActivityItem(
  post: Pick<
    BlogPostRow,
    "id" | "title" | "slug" | "excerpt" | "cover_image_url" | "published_at" | "created_at"
  >,
): MemberActivityItem {
  return {
    kind: "blog",
    id: post.id,
    href: `/blog/${post.slug}`,
    title: post.title,
    description: post.excerpt,
    occurredAt: post.published_at || post.created_at,
    imageUrl: post.cover_image_url,
  };
}

/** Riwayat profil: Pin dan artikel digabung, terbaru dulu. */
export function newestActivity(items: MemberActivityItem[]): MemberActivityItem[] {
  return items
    .toSorted((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
    .slice(0, ACTIVITY_LIMIT);
}
