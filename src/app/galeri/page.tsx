import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  getApprovedMediaCategories,
  getApprovedMediaPage,
  getSettings,
} from "@/lib/data";
import { PageShell } from "@/components/public/page-shell";
import { GaleriBrowser } from "@/components/public/galeri-browser";
import { Pagination } from "@/components/public/pagination";
import { MotionLink } from "@/components/motion";
import { buttonClass } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { JsonLd } from "@/components/seo/json-ld";
import {
  GALLERY_PAGE_SIZE,
  GALLERY_QUERY_LIMIT,
  galleryQuery,
  normalizeMediaAspect,
  type GalleryFilters,
} from "@/lib/media/filter";
import { buildPageMetadata, PUBLIC_PAGE_SEO } from "@/lib/seo";
import { breadcrumbStructuredData } from "@/lib/seo/structured-data";
import { normalizeQueryFilter, parsePageParam } from "@/lib/utils/url";

export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  return buildPageMetadata(await getSettings(), PUBLIC_PAGE_SEO.galeri);
}

export default async function GaleriPage({
  searchParams,
}: {
  searchParams: Promise<{
    page?: string;
    type?: string;
    category?: string;
    q?: string;
    aspect?: string;
    view?: string;
  }>;
}) {
  // Mulai query yang tidak bergantung searchParams sejak awal agar tidak menunggu berurutan.
  const settingsPromise = getSettings();
  const categoriesPromise = getApprovedMediaCategories();
  const {
    page: pageParam,
    type: typeParam,
    category: categoryParam,
    q: queryParam,
    aspect: aspectParam,
    view: viewParam,
  } = await searchParams;
  const page = parsePageParam(pageParam);
  const offset = (page - 1) * GALLERY_PAGE_SIZE;
  // p_offset pada fungsi SQL memakai integer 32-bit.
  if (offset > 2_147_483_647) notFound();
  const filters: GalleryFilters = {
    type: typeParam === "photo" || typeParam === "video" ? typeParam : "all",
    category: normalizeQueryFilter(categoryParam),
    q: normalizeQueryFilter(queryParam, GALLERY_QUERY_LIMIT) ?? "",
    aspect: normalizeMediaAspect(aspectParam),
    view: viewParam === "3d" ? "3d" : "grid",
  };
  const query = galleryQuery(filters);

  const [settings, categories, result] = await Promise.all([
    settingsPromise,
    categoriesPromise,
    getApprovedMediaPage({
      limit: GALLERY_PAGE_SIZE,
      offset,
      type: query.type,
      category: query.category,
      query: query.q,
      aspect: filters.aspect,
    }),
  ]);
  const totalPages = Math.ceil(result.total / GALLERY_PAGE_SIZE);
  if (page > Math.max(1, totalPages)) notFound();

  return (
    <PageShell>
      <JsonLd
        data={breadcrumbStructuredData(settings, [
          { name: "Beranda", path: "/" },
          { name: "Galeri", path: "/galeri" },
        ])}
      />
      <PageHeader
        size="large"
        title="Galeri"
        description={`Foto dan video dari ${settings.site_name}`}
        action={
          <MotionLink
            href="/album"
            prefetch={false}
            className={buttonClass({ variant: "secondary", size: "sm" })}
          >
            Lihat per album
          </MotionLink>
        }
      />
      <GaleriBrowser
        media={result.items}
        totalCount={result.total}
        photoTotal={result.photoTotal}
        videoTotal={result.videoTotal}
        hasAnyVideos={result.hasAnyVideos}
        filters={filters}
        categories={categories}
      />
      <Pagination
        basePath="/galeri"
        current={page}
        total={totalPages}
        query={query}
      />
    </PageShell>
  );
}
