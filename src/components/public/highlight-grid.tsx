import { ImageIcon } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { MediaGrid } from "./media-grid";
import type { MediaWithSlideCount } from "@/lib/media/slides";

/** Grid masonry "Sorotan" dengan kolom adaptif sesuai jumlah pin pilihan. */
export function HighlightGrid({ media }: { media: MediaWithSlideCount[] }) {
  if (media.length === 0) {
    return (
      <EmptyState
        illustration="gallery"
        icon={<ImageIcon className="h-8 w-8" />}
        title="Belum ada sorotan"
        description="Foto & video yang dipin admin akan tampil di sini."
      />
    );
  }

  return <MediaGrid items={media} balancedAspect />;
}
