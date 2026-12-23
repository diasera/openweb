"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import {
  type ActionResult,
  finishAction,
  validationErrorMessage,
} from "@/lib/action-result";
import { INVALID_INPUT, isOneOf, isValidId } from "@/lib/admin/guard";
import {
  isManagedImageUrl,
  type ManagedImageAsset,
  removeManagedImagesIfUnused,
  resolveManagedImageFromForm,
} from "@/lib/assets/managed-images";
import { requireFeature } from "@/lib/auth";
import {
  articleImageSources,
  normalizeArticleHtml,
  normalizeArticleJson,
} from "@/lib/blog/content";
import { adminFeatureHref } from "@/lib/constants";
import type { PostStatus } from "@/lib/db/rows";
import { revalidateSeoIndexes } from "@/lib/seo/revalidate";
import * as content from "@/lib/store/content";
import { attempt } from "@/lib/store/job";

const POST_STATUSES = ["draft", "published", "archived"] as const satisfies readonly PostStatus[];

const schema = z.object({
  id: z.union([z.literal(""), z.uuid("ID artikel tidak valid")]),
  title: z.string().trim().min(1, "Judul wajib diisi").max(160),
  excerpt: z.string().trim().max(300),
  category: z.string().trim().max(40),
  tags: z.string().trim().max(200),
  content_html: z.string().max(300000),
  content_json: z.string().max(600000),
  status: z.enum(POST_STATUSES),
});

/**
 * Gambar artikel (cover maupun inline) masih dipakai bila nama objeknya muncul
 * di cover_image_url atau content_html artikel mana pun. Gagal cek = dipertahankan.
 */
async function isArticleImageInUse(url: string): Promise<boolean> {
  const name = new URL(url).pathname.split("/").pop();
  if (!name) return true;
  return (await content.articleFilesInUse([decodeURIComponent(name)])).size > 0;
}

const removeImagesIfUnused = (assets: readonly ManagedImageAsset[]) =>
  removeManagedImagesIfUnused(assets, isArticleImageInUse);

/** Gambar inline terkelola yang ada di `previousHtml` tetapi tidak lagi di `nextHtml`. */
function droppedInlineImages(previousHtml: string, nextHtml = ""): ManagedImageAsset[] {
  const kept = new Set(articleImageSources(nextHtml));
  return articleImageSources(previousHtml)
    .filter((url) => !kept.has(url) && isManagedImageUrl("blog-inline", url))
    .map((url) => ({ kind: "blog-inline" as const, url }));
}

/** Gambar sebuah artikel yang tidak lagi muncul di versi barunya. */
const replacedImages = (
  previous: content.PreviousPost | null,
  coverChanged: boolean,
  nextHtml?: string,
): ManagedImageAsset[] => [
  ...(coverChanged && previous?.cover_image_url
    ? [{ kind: "blog-cover" as const, url: previous.cover_image_url }]
    : []),
  ...droppedInlineImages(previous?.content_html ?? "", nextHtml),
];

/** Artikel tampil di admin, dasbor, beranda, /blog, detailnya, Kilas Balik, sitemap, dan feed. */
function revalidateBlog(slugs: readonly string[]) {
  revalidatePath(adminFeatureHref("blog"));
  revalidatePath("/profil");
  revalidatePath("/");
  revalidatePath("/blog");
  revalidatePath("/kilas-balik");
  updateTag("wrapped");
  for (const slug of new Set(slugs)) revalidatePath(`/blog/${slug}`);
  revalidateSeoIndexes();
}

function parseTags(value: string): string[] {
  return value
    ? [...new Set(value.split(",").map((tag) => tag.trim().replace(/^#/, "")).filter(Boolean))]
    : [];
}

export async function savePost(formData: FormData): Promise<ActionResult & { id?: string }> {
  const admin = await requireFeature("blog");
  const parsed = schema.safeParse({
    id: formData.get("id") ?? "",
    title: formData.get("title") ?? "",
    excerpt: formData.get("excerpt") ?? "",
    category: formData.get("category") ?? "",
    tags: formData.get("tags") ?? "",
    content_html: formData.get("content_html") ?? "",
    content_json: formData.get("content_json") ?? "",
    status: formData.get("status") ?? "draft",
  });
  if (!parsed.success) return { error: validationErrorMessage(parsed) };
  const { id, title, excerpt, category, status, ...input } = parsed.data;

  let contentJson: object | null = null;
  try {
    contentJson = input.content_json ? normalizeArticleJson(JSON.parse(input.content_json)) : null;
  } catch {
    return { error: "Konten editor tidak valid. Muat ulang halaman agar isi artikel tidak rusak." };
  }
  const contentHtml = normalizeArticleHtml(input.content_html);
  const tags = parseTags(input.tags);

  // Cover opsional — diperiksa terakhir, setelah semua isian lolos.
  const cover = await resolveManagedImageFromForm("blog-cover", formData, "cover", admin.id);
  if (!cover.ok) return { error: cover.error };
  const removesCover = formData.get("cover_remove") === "1";

  const fallback = id ? "Gagal memperbarui artikel." : "Gagal membuat artikel.";
  const saved = await attempt("blog:save", fallback, () =>
    content.savePost(
      id || null,
      {
        title,
        excerpt: excerpt || null,
        category: category || null,
        tags: tags.length ? tags : null,
        content_html: contentHtml,
        content_json: contentJson,
        status,
        cover_image_url: cover.asset?.url ?? (removesCover ? null : undefined),
      },
      admin,
    ),
  );
  if (!saved.ok) {
    if (cover.asset) await removeImagesIfUnused([cover.asset]);
    return { error: saved.error };
  }
  const { slug, previous } = saved.data;
  const coverChanged = Boolean(cover.asset) || removesCover;
  await removeImagesIfUnused(replacedImages(previous, coverChanged, contentHtml));
  revalidateBlog(previous ? [previous.slug, slug] : [slug]);
  return { id: saved.data.id };
}

export async function setPostStatus(id: string, status: PostStatus): Promise<ActionResult> {
  await requireFeature("blog");
  if (!isValidId(id) || !isOneOf(status, POST_STATUSES)) return INVALID_INPUT;
  const saved = await attempt("blog:status", "Gagal mengubah status artikel.", () =>
    content.setPostStatus(id, status),
  );
  return finishAction(saved, (slug) => revalidateBlog([slug]));
}

export async function deletePost(id: string): Promise<ActionResult> {
  await requireFeature("blog");
  if (!isValidId(id)) return INVALID_INPUT;
  const deleted = await attempt("blog:delete", "Gagal menghapus artikel.", () =>
    content.deletePost(id),
  );
  if (deleted.ok) await removeImagesIfUnused(replacedImages(deleted.data, true));
  return finishAction(deleted, ({ slug }) => revalidateBlog([slug]));
}
