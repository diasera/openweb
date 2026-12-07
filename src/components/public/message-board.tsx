import { MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { cardClass } from "@/components/ui/card";
import { cn } from "@/lib/utils/cn";
import { MessageComposer } from "./message-composer";
import { MessageDeck3D } from "./message-deck-3d";
import { MessageFeedBrowser } from "./message-feed-browser";
import type { PublicMessage } from "@/lib/data";

const TITLE = "Pesan Anonim";
const SUBTITLE = "Kirim pesan atau Songfess tanpa nama & tanpa login.";

/**
 * Section pesan reusable:
 * - `section` (Beranda): panggung **Spatial Deck 3D/4D** maks. 8 kartu melayang
 *   melengkung di ruang perspektif (bisa digeser, diklik maju ke depan, & miring
 *   mengikuti kursor) — menggantikan baris 2D datar sambil tetap ringkas.
 * - `page` (/pesan): penjelajah lengkap dengan pencarian, filter, urut, serta
 *   pilihan tampilan **Ruang 3D** dan **Papan** masonry 3D.
 */
export function MessageBoard({
  messages,
  actionHref,
  showComposer = true,
  emptyDescription = "Belum ada pesan anonim. Jadilah yang pertama mengirim.",
  composerSuccessNote,
  variant = "section",
}: {
  messages: PublicMessage[];
  actionHref?: string;
  showComposer?: boolean;
  emptyDescription?: string;
  composerSuccessNote?: string;
  variant?: "section" | "page";
}) {
  const panel = variant === "section";
  const previewMessages = panel ? messages.slice(0, 8) : messages;

  return (
    <section
      id="pesan"
      aria-labelledby={panel ? "pesan-title" : undefined}
      className={cn(
        "scroll-mt-24",
        panel && cardClass("elevated", "relative overflow-x-clip p-4 sm:p-6"),
      )}
    >
      {variant === "page" ? (
        <PageHeader size="large" title={TITLE} description={SUBTITLE} />
      ) : (
        <div className="mb-4 space-y-1">
          <SectionHeader
            id="pesan-title"
            title={TITLE}
            count={messages.length}
            actionHref={actionHref}
            actionLabel="Semua"
            className="mb-0"
          />
          <p className="text-muted text-footnote">{SUBTITLE}</p>
        </div>
      )}
      {showComposer && (
        <div className="mb-3">
          <MessageComposer successNote={composerSuccessNote} />
        </div>
      )}
      {variant === "page" ? (
        <MessageFeedBrowser
          messages={messages}
          emptyDescription={emptyDescription}
        />
      ) : previewMessages.length > 0 ? (
        <MessageDeck3D messages={previewMessages} actionHref={actionHref} />
      ) : (
        <EmptyState
          illustration="messages"
          icon={<MessageSquare className="h-8 w-8" />}
          title="Belum ada pesan"
          description={emptyDescription}
        />
      )}
    </section>
  );
}
