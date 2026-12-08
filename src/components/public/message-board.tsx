import { MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { SectionHeader } from "@/components/ui/section-header";
import { MessageComposer } from "./message-composer";
import { MessageDeck3D } from "./message-deck-3d";
import type { PublicMessage } from "@/lib/data";

export const MESSAGE_BOARD_TITLE = "Pesan Anonim";
export const MESSAGE_BOARD_SUBTITLE =
  "Kirim pesan atau Songfess tanpa nama & tanpa login.";

/**
 * Section Pesan Anonim khusus Beranda (ringan — tidak ikut menarik
 * `MessageFeedBrowser` / pencarian / filter ke bundle halaman utama).
 */
export function MessageBoard({
  messages,
  actionHref,
  showComposer = true,
  emptyDescription = "Belum ada pesan anonim. Jadilah yang pertama mengirim.",
  composerSuccessNote,
}: {
  messages: PublicMessage[];
  actionHref?: string;
  showComposer?: boolean;
  emptyDescription?: string;
  composerSuccessNote?: string;
}) {
  const previewMessages = messages.slice(0, 8);

  return (
    <section
      id="pesan"
      aria-labelledby="pesan-title"
      className="relative scroll-mt-24 overflow-x-clip"
    >
      <div className="mb-4 space-y-2">
        <SectionHeader
          id="pesan-title"
          title={MESSAGE_BOARD_TITLE}
          count={messages.length}
          actionHref={actionHref}
          actionLabel="Semua"
          className="mb-0"
        />
        <p className="text-muted text-footnote">{MESSAGE_BOARD_SUBTITLE}</p>
      </div>
      {showComposer && (
        <div className="mb-3">
          <MessageComposer successNote={composerSuccessNote} />
        </div>
      )}
      {previewMessages.length > 0 ? (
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
