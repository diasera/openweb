import { ArrowUpRight, MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { HorizontalRail } from "@/components/ui/horizontal-rail";
import { PageHeader } from "@/components/ui/page-header";
import { SectionHeader } from "@/components/ui/section-header";
import { cardClass } from "@/components/ui/card";
import { listReveal, MotionLink } from "@/components/motion";
import { cn } from "@/lib/utils/cn";
import { MessageComposer } from "./message-composer";
import { MessageCard } from "./message-card";
import { MessageFeedBrowser } from "./message-feed-browser";
import type { PublicMessage } from "@/lib/data";

const TITLE = "Pesan Anonim";
const SUBTITLE = "Kirim pesan atau Songfess tanpa nama & tanpa login.";

/**
 * Section pesan reusable:
 * - `section` (Beranda): horizontal peek rail kompak maks. 6 kartu sehingga
 *   tetap ringkas (<320px) meski situs memiliki 500+ pesan — bebas kesan spam.
 * - `page` (/pesan): penjelajah padat dengan pencarian, filter, urut, & paginasi.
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
  const previewMessages = panel ? messages.slice(0, 6) : messages;

  return (
    <section
      id="pesan"
      aria-labelledby={panel ? "pesan-title" : undefined}
      className={cn(
        "scroll-mt-24",
        panel && cardClass("elevated", "relative overflow-hidden p-4 sm:p-6"),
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
        <div className="mb-4">
          <MessageComposer successNote={composerSuccessNote} />
        </div>
      )}
      {variant === "page" ? (
        <MessageFeedBrowser
          messages={messages}
          emptyDescription={emptyDescription}
        />
      ) : previewMessages.length > 0 ? (
        <HorizontalRail
          showArrows={previewMessages.length > 2}
          prevLabel="Geser pesan ke kiri"
          nextLabel="Geser pesan ke kanan"
          trackClassName="-mx-4 scroll-px-4 items-stretch gap-3 px-4 pb-1 sm:-mx-6 sm:scroll-px-6 sm:px-6"
        >
          {previewMessages.map((m, index) => (
            <div
              key={m.id}
              {...listReveal(index)}
              className="w-[16.5rem] shrink-0 sm:w-[18.25rem]"
            >
              <MessageCard message={m} compact />
            </div>
          ))}
          {actionHref && (
            <MotionLink
              href={actionHref}
              className="motion-pressable glass-well flex w-40 shrink-0 flex-col items-center justify-center gap-2 rounded-card border-dashed p-4 text-center transition-colors hover:bg-white/40 dark:hover:bg-white/10"
            >
              <span className="glass-pill-subtle text-primary-readable grid size-10 place-items-center rounded-full">
                <ArrowUpRight className="size-5" aria-hidden="true" />
              </span>
              <span className="font-display text-xs font-bold text-foreground">
                Lihat semua pesan
              </span>
            </MotionLink>
          )}
        </HorizontalRail>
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
