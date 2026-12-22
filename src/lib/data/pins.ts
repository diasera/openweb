import { unstable_cache } from "next/cache";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import { slideAspectRatio, stageRatios } from "@/lib/media/display";
import {
  orderPins,
  PIN_ORDER_TAG,
  pinNeighborIds,
  type PinNeighbor,
  type PinNeighbors,
} from "@/lib/media/pin-order";
import type { MediaSlide } from "@/lib/media/slides";
import { pinLabel } from "@/lib/seo/media";
import type { MediaRow } from "@/lib/types/database";
import { getPinAlbum } from "./albums";
import { DEMO_MEDIA } from "./demo";
import { getMediaSlides } from "./media";
import { optionalRead, unwrapFeature } from "./read";

/** Batas baris satu respons API; pin yang lebih lama tidak punya tetangga geser. */
const PIN_ORDER_LIMIT = 1000;

const NEIGHBOR_COLUMNS =
  "id, type, title, caption, category, url, mime_type, uploader_name, width, height, created_at, album_id" as const;

type NeighborRow = Pick<
  MediaRow,
  | keyof MediaSlide
  | "title"
  | "caption"
  | "category"
  | "uploader_name"
  | "created_at"
  | "album_id"
>;

/**
 * Urutan geser seluruh pin. Hanya daftar id yang disimpan, dan disapu lewat
 * PIN_ORDER_TAG, jadi halaman pin tidak membaca seluruh koleksi berulang kali.
 */
const readPinOrder = unstable_cache(
  async (): Promise<string[]> =>
    orderPins(
      unwrapFeature(
        "pin-order",
        await createPublicSupabase()
          .from("media")
          .select("id, album_id, is_pinned, created_at")
          .eq("status", "approved")
          .order("created_at", { ascending: false })
          .limit(PIN_ORDER_LIMIT),
        [],
      ),
    ),
  ["pin-order"],
  { revalidate: 600, tags: [PIN_ORDER_TAG] },
);

/** Isi demo tidak pernah masuk cache, supaya tidak tertinggal setelah database dipasang. */
async function getPinOrder(): Promise<string[]> {
  return isSupabaseConfigured() ? readPinOrder() : orderPins(DEMO_MEDIA);
}

async function readNeighborRows(ids: string[]): Promise<NeighborRow[]> {
  if (ids.length === 0) return [];
  if (!isSupabaseConfigured()) return DEMO_MEDIA.filter((item) => ids.includes(item.id));
  return unwrapFeature(
    "pin-neighbors",
    await createPublicSupabase()
      .from("media")
      .select(NEIGHBOR_COLUMNS)
      .in("id", ids)
      .eq("status", "approved"),
    [],
  );
}

/** Mundur memperlihatkan foto terakhir pin sebelumnya, maju foto pertama pin berikutnya. */
async function toNeighbor(row: NeighborRow, edge: "first" | "last"): Promise<PinNeighbor | null> {
  const [slides, { seo }] = await Promise.all([
    getMediaSlides(row),
    getPinAlbum(row.album_id, row.id),
  ]);
  const at = edge === "first" ? 0 : -1;
  const preview = slides.at(at);
  const stage = stageRatios(slides.map(slideAspectRatio)).at(at);
  return preview && stage ? { id: row.id, label: pinLabel(row, seo), preview, stage } : null;
}

/** Pin yang dituju saat digeser melewati foto pertama atau terakhir. */
export async function getPinNeighbors(id: string): Promise<PinNeighbors> {
  return optionalRead(
    "pin-neighbors",
    async () => {
      const ids = pinNeighborIds(await getPinOrder(), id);
      const rows = await readNeighborRows([ids.previous, ids.next].flatMap((item) => item ?? []));
      const find = (target: string | null) => rows.find((row) => row.id === target);
      const previous = find(ids.previous);
      const next = find(ids.next);
      const [before, after] = await Promise.all([
        previous ? toNeighbor(previous, "last") : null,
        next ? toNeighbor(next, "first") : null,
      ]);
      return { previous: before, next: after };
    },
    { previous: null, next: null },
  );
}
