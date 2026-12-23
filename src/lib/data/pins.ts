import { slideAspectRatio, stageRatios } from "@/lib/media/display";
import {
  orderPins,
  PIN_ORDER_TAG,
  pinNeighborIds,
  type PinNeighbor,
  type PinNeighbors,
} from "@/lib/media/pin-order";
import { pinLabel } from "@/lib/seo/media";
import { optionalRead } from "./read";
import type { PinCard } from "./shapes";
import { read, stored } from "./source";

/**
 * Urutan geser seluruh pin. Hanya daftar id yang disimpan, dan disapu lewat
 * PIN_ORDER_TAG, jadi halaman pin tidak membaca seluruh koleksi berulang kali.
 */
const getPinOrder = stored(
  async () => orderPins(await read("getPinOrderRows")()),
  "pin-order",
  { revalidate: 600, tags: [PIN_ORDER_TAG] },
);

/** Mundur memperlihatkan foto terakhir pin sebelumnya, maju foto pertama pin berikutnya. */
function toNeighbor(card: PinCard | undefined, edge: "first" | "last"): PinNeighbor | null {
  if (!card) return null;
  const at = edge === "first" ? 0 : -1;
  const preview = card.slides.at(at);
  const stage = stageRatios(card.slides.map(slideAspectRatio)).at(at);
  return preview && stage
    ? { id: card.id, label: pinLabel(card, card.seo), preview, stage }
    : null;
}

/** Pin yang dituju saat digeser melewati foto pertama atau terakhir. */
export function getPinNeighbors(id: string): Promise<PinNeighbors> {
  return optionalRead(
    "pin-neighbors",
    async () => {
      const ids = pinNeighborIds(await getPinOrder(), id);
      const cards = await read("getPinCards")(
        [ids.previous, ids.next].flatMap((neighbor) => neighbor ?? []),
      );
      return {
        previous: toNeighbor(cards.find((card) => card.id === ids.previous), "last"),
        next: toNeighbor(cards.find((card) => card.id === ids.next), "first"),
      };
    },
    { previous: null, next: null },
  );
}
