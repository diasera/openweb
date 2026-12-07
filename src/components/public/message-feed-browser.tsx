"use client";

import { useMemo, useState } from "react";
import { Box, LayoutGrid, MessageSquare } from "lucide-react";
import { EmptyState } from "@/components/ui/empty-state";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { Masonry } from "@/components/ui/masonry";
import { SearchInput } from "@/components/ui/search-input";
import { Segmented } from "@/components/ui/segmented";
import { Button } from "@/components/ui/button";
import { listReveal } from "@/components/motion";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { MessageCard } from "./message-card";
import { MessageDeck3D } from "./message-deck-3d";

type MessageFilter = "all" | "songfess" | "plain";
type MessageSort = "latest" | "popular";
type MessageViewMode = "spatial" | "board";

const PAGE_STEP = 18;

/**
 * Penjelajah papan pesan khusus halaman /pesan: pencarian teks, filter
 * Semua/Songfess/Pesan biasa, urutan Terbaru/Terpopuler, pilihan tampilan
 * **Ruang 3D** (karusel spasial) ↔ **Papan** (grid masonry 3D), & paginasi.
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
  const [viewMode, setViewMode] = useState<MessageViewMode>("spatial");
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
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {messages.length > 3 && (
            <div className="min-w-[12rem] flex-1">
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
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {messages.length > 3 && (
              <LiquidPillScrubber
                role="group"
                size="sm"
                ariaLabel="Urutan pesan"
                value={sort}
                onChange={setSort}
                options={[
                  { value: "latest", label: "Terbaru" },
                  { value: "popular", label: "Terpopuler" },
                ]}
              />
            )}

            <LiquidPillScrubber
              role="group"
              size="sm"
              ariaLabel="Mode tampilan pesan"
              value={viewMode}
              onChange={setViewMode}
              options={[
                {
                  value: "spatial",
                  label: "Ruang 3D",
                  icon: <Box className="size-3.5" aria-hidden="true" />,
                },
                {
                  value: "board",
                  label: "Papan",
                  icon: <LayoutGrid className="size-3.5" aria-hidden="true" />,
                },
              ]}
            />
          </div>
        </div>

        {messages.length > 3 && hasSongfess && (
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

      {visible.length === 0 ? (
        <EmptyState
          illustration="search"
          icon={<MessageSquare className="h-8 w-8" />}
          title="Tidak ada pesan yang cocok"
          description="Coba kata kunci lain atau ubah penyaring jenis pesan."
        />
      ) : viewMode === "spatial" ? (
        <div className="glass-card rounded-card overflow-x-clip px-3 py-4 sm:px-5 sm:py-5">
          <MessageDeck3D messages={filtered} />
        </div>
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
