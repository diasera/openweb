"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { Masonry } from "@/components/ui/masonry";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { listReveal } from "@/components/motion";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { MessageCard } from "./message-card";

type MessageFilter = "all" | "songfess" | "plain";
type MessageSort = "latest" | "popular";

const PAGE_STEP = 18;

/**
 * Penjelajah papan pesan khusus halaman /pesan: pencarian teks, filter
 * Semua/Songfess/Pesan biasa, urutan Terbaru/Terpopuler, dan paginasi bertahap.
 */
export function MessageFeedBrowser({
  messages,
  emptyDescription,
}: {
  messages: PublicMessage[];
  emptyDescription: string;
}) {
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [sort, setSort] = useState<MessageSort>("latest");
  const [visibleCount, setVisibleCount] = useState(PAGE_STEP);

  const hasSongfess = useMemo(
    () => messages.some((m) => Boolean(parseSongfessContent(m.content).trackId)),
    [messages],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase();
    const list = messages.filter((m) => {
      const parsed = parseSongfessContent(m.content);
      if (filter === "songfess" && !parsed.trackId) return false;
      if (filter === "plain" && parsed.trackId) return false;
      if (q && !parsed.text.toLocaleLowerCase().includes(q)) return false;
      return true;
    });

    if (sort === "popular") {
      return list.toSorted(
        (a, b) =>
          b.likes - a.likes ||
          Date.parse(b.created_at) - Date.parse(a.created_at),
      );
    }
    return list;
  }, [filter, messages, query, sort]);

  const visible = filtered.slice(0, visibleCount);
  const remaining = Math.max(0, filtered.length - visible.length);

  if (messages.length === 0) {
    return (
      <EmptyState
        illustration="messages"
        icon={<MessageSquare className="h-8 w-8" />}
        title="Belum ada pesan"
        description={emptyDescription}
      />
    );
  }

  return (
    <div className="space-y-4">
      {messages.length > 3 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <div className="min-w-0 flex-1">
              <SearchInput
                value={query}
                onChange={(next) => {
                  setQuery(next);
                  setVisibleCount(PAGE_STEP);
                }}
                placeholder="Cari isi pesan…"
                label="Cari pesan anonim"
              />
            </div>
            <button
              type="button"
              onClick={() =>
                setSort((prev) => (prev === "latest" ? "popular" : "latest"))
              }
              className="motion-pressable glass-pill-subtle text-foreground inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition-colors"
            >
              <ArrowUpDown className="size-3.5" aria-hidden="true" />
              {sort === "popular" ? "Terpopuler" : "Terbaru"}
            </button>
          </div>

          {hasSongfess && (
            <Segmented
              label="Filter jenis pesan"
              value={filter}
              onChange={(next) => {
                setFilter(next);
                setVisibleCount(PAGE_STEP);
              }}
              options={[
                { label: "Semua", value: "all" },
                { label: "Songfess", value: "songfess" },
                { label: "Pesan Biasa", value: "plain" },
              ]}
            />
          )}
        </div>
      )}

      {visible.length === 0 ? (
        <EmptyState
          illustration="search"
          icon={<MessageSquare className="h-8 w-8" />}
          title="Tidak ada pesan yang cocok"
          description="Coba kata kunci lain atau ubah penyaring jenis pesan."
        />
      ) : (
        <>
          <Masonry mobileCols={1} itemCount={visible.length}>
            {visible.map((m, index) => (
              <div key={m.id} {...listReveal(index)}>
                <MessageCard message={m} />
              </div>
            ))}
          </Masonry>

          {remaining > 0 && (
            <div className="flex justify-center pt-2">
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setVisibleCount((prev) => prev + PAGE_STEP)}
              >
                Muat lebih banyak ({remaining} tersisa)
              </Button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
