import { MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { MessageComposer } from "./message-composer";
import { MessageDeck3D } from "./message-deck-3d";
import { MessageFeedBrowser } from "./message-feed-browser";
import type { PublicMessage } from "@/lib/data";

const TITLE = "Pesan Anonim";
const SUBTITLE = "Kirim pesan atau Songfess tanpa nama & tanpa login.";

/**
 * Section pesan reusable:
 * - `section` (Beranda): panggung terbuka tanpa bingkai kotak agar kartu kaca
 *   organik melayang bebas di ruang kanvas (maks. 8 pesan terbaru).
 * - `page` (/pesan): penjelajah lengkap dengan pencarian, filter, urut, serta
 *   pilihan tampilan **Panggung** dan **Papan** editorial asimetris.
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
      className="relative scroll-mt-24 overflow-x-clip"
    >
      {variant === "page" ? (
        <PageHeader size="large" title={TITLE} description={SUBTITLE} />
      ) : (
        <div className="mb-4 space-y-2">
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
        <MessageDeck3D messages={previewMessages} />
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
