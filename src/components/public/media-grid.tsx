import { listReveal } from "@/components/motion";
import { Masonry, masonryImageSizes, type MasonryDensity } from "@/components/ui/masonry";
import type { MediaWithSlideCount } from "@/lib/media/slides";
import { MediaCard } from "./media-card";

/** Satu konfigurasi kolom untuk tata letak dan pemilihan berkas gambar. */
export function MediaGrid({
  items,
  density = "comfortable",
  showMeta = false,
  balancedAspect = false,
  aboveFold = false,
}: {
  items: readonly MediaWithSlideCount[];
  density?: MasonryDensity;
  showMeta?: boolean;
  balancedAspect?: boolean;
  aboveFold?: boolean;
}) {
  const sizes = masonryImageSizes(density, items.length);
  return (
    <Masonry density={density} itemCount={items.length}>
      {items.map((item, index) => (
        <div key={item.id} {...listReveal(index, { revealOnScroll: false })}>
          <MediaCard
            media={item}
            sizes={sizes}
            showMeta={showMeta && density === "comfortable"}
            balancedAspect={balancedAspect}
            priority={aboveFold && index < 2}
          />
        </div>
      ))}
    </Masonry>
  );
}
