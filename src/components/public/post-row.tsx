import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { categoryColor } from "@/lib/categories";
import { gradientCss } from "@/lib/utils/color";
import { cardClass } from "@/components/ui/card";
import type { PublicPostCard } from "@/lib/data";
import { MotionLink, SharedMorph } from "@/components/motion";
import { cn } from "@/lib/utils/cn";

/**
 * Kartu artikel reusable:
 * - `row` (default): daftar ringkas dengan thumbnail & lebar teks editorial max 64ch.
 * - `feature`: kartu sampul editorial untuk Bento Beranda / sorotan artikel tunggal.
 */
export function PostRow({
  post,
  layout = "row",
  enableMorph = true,
  className,
}: {
  post: PublicPostCard;
  layout?: "row" | "feature";
  enableMorph?: boolean;
  className?: string;
}) {
  if (layout === "feature") {
    return (
      <MotionLink
        href={`/blog/${post.slug}`}
        className={cardClass(
          "interactive",
          cn("spatial-3d spatial-3d-slab group flex h-full flex-col", className),
        )}
      >
        <div className="relative" style={{ transformStyle: "preserve-3d" }}>
          <SharedMorph
            name={`post-cover-${post.slug}`}
            enabled={enableMorph && Boolean(post.cover_image_url)}
          >
            <div className="spatial-layer-back bg-surface-2 relative aspect-16/9 w-full overflow-hidden rounded-t-card ring-1 ring-inset ring-black/8 dark:ring-white/12">
              {post.cover_image_url ? (
                <Image
                  src={post.cover_image_url}
                  alt=""
                  fill
                  sizes="(max-width: 1023px) 100vw, 480px"
                  className="motion-media-image object-cover"
                />
              ) : (
                <div
                  className="absolute inset-0"
                  style={{ background: gradientCss(post.id) }}
                />
              )}
              <span className="media-tint" aria-hidden="true" />
            </div>
          </SharedMorph>
          {post.category && (
            <span className="spatial-layer-front media-badge pointer-events-none absolute left-3 top-3 rounded-full px-2.5 py-1 text-caption2 font-bold tracking-wide shadow-md">
              {post.category}
            </span>
          )}
        </div>
        <div className="spatial-layer-mid flex flex-1 flex-col justify-between p-4 sm:p-5">
          <div>
            <h3 className="font-display line-clamp-2 text-headline font-bold leading-snug tracking-tight sm:text-title3">
              {post.title}
            </h3>
            {post.excerpt && (
              <p className="text-muted mt-1.5 line-clamp-2 max-w-[60ch] text-footnote leading-relaxed">
                {post.excerpt}
              </p>
            )}
          </div>
          <div className="text-muted mt-4 flex items-center justify-between gap-2 border-t border-white/40 pt-3 text-caption1 tabular-nums dark:border-white/10">
            <span className="truncate">
              {post.author_name || "Redaksi"} · {post.reading_minutes} mnt baca
            </span>
            <ArrowUpRight
              className="size-4 shrink-0 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
        </div>
      </MotionLink>
    );
  }

  return (
    <MotionLink
      href={`/blog/${post.slug}`}
      className={cardClass(
        "interactive",
        cn("spatial-3d spatial-3d-slab group flex min-h-24 items-center gap-3.5 p-3.5", className),
      )}
    >
      <SharedMorph
        name={`post-cover-${post.slug}`}
        enabled={enableMorph && Boolean(post.cover_image_url)}
      >
        <div className="spatial-layer-back bg-surface-2 relative h-20 w-20 shrink-0 overflow-hidden rounded-xl ring-1 ring-inset ring-black/8 dark:ring-white/12 sm:h-22 sm:w-22">
          {post.cover_image_url ? (
            <Image
              src={post.cover_image_url}
              alt=""
              fill
              sizes="88px"
              className="motion-media-image object-cover"
            />
          ) : (
            <div className="absolute inset-0" style={{ background: gradientCss(post.id) }} />
          )}
        </div>
      </SharedMorph>
      <div className="spatial-layer-mid min-w-0 flex-1">
        {post.category && (
          <p
            className="text-caption2 font-bold tracking-wide"
            style={{ color: categoryColor(post.category) }}
          >
            {post.category}
          </p>
        )}
        <p className="font-display mt-0.5 line-clamp-2 max-w-[62ch] text-subhead font-bold leading-snug">
          {post.title}
        </p>
        {post.excerpt && (
          <p className="text-muted mt-0.5 line-clamp-2 max-w-[64ch] text-xs leading-relaxed">
            {post.excerpt}
          </p>
        )}
        <p className="text-muted mt-1.5 text-caption2 tabular-nums">
          {post.author_name || "Redaksi"} · {post.reading_minutes} mnt
        </p>
      </div>
    </MotionLink>
  );
}
