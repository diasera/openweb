import { MessageSquare } from "lucide-react";
import { Masonry } from "@/components/ui/masonry";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { cardClass } from "@/components/ui/card";
import { listReveal } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import { MessageComposer } from "./message-composer";
import { MessageCard } from "./message-card";
import { MessageFeedBrowser } from "./message-feed-browser";
import type { PublicMessage } from "@/lib/data";

const TITLE = "Pesan Anonim";
const SUBTITLE = "Siapa pun bisa kirim pesan atau Songfess — tanpa nama, tanpa login.";

/**
 * Section pesan reusable: `section` untuk beranda (permukaan terangkat bersih
 * dengan 1 kolom di ponsel & kolom adaptif di desktop), `page` untuk halaman /pesan.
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

  return (
    <section
      id="pesan"
      aria-labelledby={panel ? "pesan-title" : undefined}
      className={cn(
        "scroll-mt-24",
        panel && cardClass("elevated", "relative overflow-hidden p-5 sm:p-7"),
      )}
    >
      {variant === "page" ? (
        <PageHeader size="large" title={TITLE} description={SUBTITLE} />
      ) : (
        <SectionHeader
          id="pesan-title"
          title={TITLE}
          subtitle={SUBTITLE}
          actionHref={actionHref}
          actionLabel="Semua pesan"
        />
      )}
      {showComposer && (
        <div className="mb-5">
          <MessageComposer successNote={composerSuccessNote} />
        </div>
      )}
      {variant === "page" ? (
        <MessageFeedBrowser
          messages={messages}
          emptyDescription={emptyDescription}
        />
      ) : messages.length > 0 ? (
        <Masonry mobileCols={1} itemCount={messages.length}>
          {messages.map((m, index) => (
            <div key={m.id} {...listReveal(index)}>
              <MessageCard message={m} />
            </div>
          ))}
        </Masonry>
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
