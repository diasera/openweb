"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import * as m from "motion/react-m";
import { LayoutGrid, List, X } from "lucide-react";
import { useLiquidScrub } from "@/components/motion";
import { SectionHeader } from "@/components/ui/section-header";
import { Segmented } from "@/components/ui/segmented";
import { MemberHeatmap } from "@/components/public/profil/member-heatmap";
import {
  MemberTimeline,
  type MemberTimelineViewMode,
} from "@/components/public/profil/member-timeline";
import {
  activityDateKey,
  type ActivityHeatmap,
  type MemberActivityItem,
} from "@/lib/members/activity-shared";
import { formatCalendarDate } from "@/lib/utils/time";
import { cn } from "@/lib/utils/cn";

type ActivityKindFilter = "all" | "media" | "blog";

const VIEW_MODES: readonly MemberTimelineViewMode[] = ["timeline", "grid"];

/**
 * Penjelajah aktivitas anggota terpadu: menyambungkan klik sel pada
 * `MemberHeatmap` ke `MemberTimeline` beserta filter Semua/Media/Artikel dan
 * sakelar tampilan Linimasa/Grid berbasis `useLiquidScrub` iOS 26 Presisi.
 */
export function MemberActivityExplorer({
  initialHeatmap,
  items,
  memberName,
  memberLabel,
}: {
  initialHeatmap: ActivityHeatmap;
  items: MemberActivityItem[];
  memberName: string;
  memberLabel: string;
}) {
  const viewTrackRef = useRef<HTMLDivElement>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<ActivityKindFilter>("all");
  const [viewMode, setViewMode] = useState<MemberTimelineViewMode>("timeline");

  const viewIndex = viewMode === "grid" ? 1 : 0;
  const handleViewCommit = useCallback((index: number) => {
    const next = VIEW_MODES[index];
    if (next) setViewMode(next);
  }, []);

  const viewScrub = useLiquidScrub(viewTrackRef, {
    activeIndex: viewIndex,
    itemSelector: "[data-view-index]",
    onCommit: handleViewCommit,
    verticalPinch: false,
    horizontalOverdrag: true,
    popOutScale: 1.15,
  });

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (kindFilter !== "all" && item.kind !== kindFilter) return false;
      if (selectedDate && activityDateKey(item) !== selectedDate) return false;
      return true;
    });
  }, [items, kindFilter, selectedDate]);

  const hasMedia = items.some((i) => i.kind === "media");
  const hasBlog = items.some((i) => i.kind === "blog");
  const showControls = items.length > 0 && (hasMedia || hasBlog);

  return (
    <div className="space-y-8">
      <MemberHeatmap
        items={items}
        heatmap={initialHeatmap}
        memberLabel={memberLabel}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      <section aria-labelledby="member-timeline" className="space-y-4">
        <SectionHeader
          id="member-timeline"
          eyebrow="Riwayat tag"
          title={`Jejak ${memberLabel.toLocaleLowerCase()}`}
          count={filtered.length}
        />

        {showControls && (
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            {hasMedia && hasBlog ? (
              <div className="min-w-52 flex-1">
                <Segmented
                  value={kindFilter}
                  onChange={setKindFilter}
                  options={[
                    { label: "Semua", value: "all" },
                    { label: "Media", value: "media" },
                    { label: "Artikel", value: "blog" },
                  ]}
                />
              </div>
            ) : (
              <span />
            )}

            <m.div
              ref={viewTrackRef}
              role="group"
              aria-label="Mode tampilan jejak aktivitas"
              data-liquid-interactive
              data-scrubbing={viewScrub.dragging || undefined}
              data-lifted={viewScrub.lifted || undefined}
              {...viewScrub.handlers}
              style={{
                x: viewScrub.containerMotion.x,
                y: viewScrub.containerMotion.y,
                scaleX: viewScrub.containerMotion.scaleX,
                scaleY: viewScrub.containerMotion.scaleY,
                transformOrigin: viewScrub.containerOrigin,
              }}
              className="liquid-pill-track relative inline-flex shrink-0 touch-pan-y select-none items-center overflow-visible rounded-full p-1"
            >
              {viewScrub.ready && (
                <m.span
                  aria-hidden="true"
                  data-dragging={viewScrub.dragging ? "true" : "false"}
                  data-lifted={viewScrub.lifted ? "true" : "false"}
                  className={cn(
                    "liquid-pill-thumb pointer-events-none absolute left-0 top-0 rounded-full",
                    viewScrub.lifted ? "z-20" : "z-0",
                  )}
                  style={{
                    x: viewScrub.motionValues.x,
                    y: viewScrub.motionValues.y,
                    width: viewScrub.motionValues.width,
                    height: viewScrub.motionValues.height,
                    scaleX: viewScrub.motionValues.scaleX,
                    scaleY: viewScrub.motionValues.scaleY,
                  }}
                />
              )}

              <button
                type="button"
                data-view-index={0}
                aria-pressed={viewMode === "timeline"}
                onClick={() => setViewMode("timeline")}
                className={cn(
                  "motion-pressable relative z-10 inline-flex min-h-9 touch-pan-y select-none items-center gap-1.5 rounded-full px-3 py-1.5 text-caption1 font-semibold transition-colors",
                  viewScrub.previewIndex === 0
                    ? "text-foreground"
                    : "text-muted hover:text-foreground",
                )}
              >
                <List className="relative z-10 size-3.5" aria-hidden="true" />
                <span className="relative z-10">Linimasa</span>
              </button>
              <button
                type="button"
                data-view-index={1}
                aria-pressed={viewMode === "grid"}
                onClick={() => setViewMode("grid")}
                className={cn(
                  "motion-pressable relative z-10 inline-flex min-h-9 touch-pan-y select-none items-center gap-1.5 rounded-full px-3 py-1.5 text-caption1 font-semibold transition-colors",
                  viewScrub.previewIndex === 1
                    ? "text-foreground"
                    : "text-muted hover:text-foreground",
                )}
              >
                <LayoutGrid className="relative z-10 size-3.5" aria-hidden="true" />
                <span className="relative z-10">Grid</span>
              </button>

              {viewScrub.ready && (
                <m.div
                  aria-hidden="true"
                  style={{ clipPath: viewScrub.loupeClipPath }}
                  className={cn(
                    "pointer-events-none absolute inset-0 z-30 inline-flex items-center p-1 transition-opacity duration-150",
                    viewScrub.lifted ? "opacity-100" : "opacity-0",
                  )}
                >
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-caption1 font-semibold text-foreground">
                    <span className="inline-flex origin-center scale-[1.1] items-center gap-1.5">
                      <List className="size-3.5" aria-hidden="true" />
                      <span>Linimasa</span>
                    </span>
                  </span>
                  <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 text-caption1 font-semibold text-foreground">
                    <span className="inline-flex origin-center scale-[1.1] items-center gap-1.5">
                      <LayoutGrid className="size-3.5" aria-hidden="true" />
                      <span>Grid</span>
                    </span>
                  </span>
                </m.div>
              )}
            </m.div>
          </div>
        )}

        {selectedDate && (
          <div className="border-primary/25 bg-primary/8 flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2 text-xs">
            <span>
              Menampilkan jejak pada{" "}
              <strong>{formatCalendarDate(selectedDate, "dayMonth")}</strong>
            </span>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="text-primary-readable inline-flex items-center gap-1 font-semibold hover:underline"
            >
              Reset
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <MemberTimeline
          memberName={memberName}
          memberLabel={memberLabel}
          items={filtered}
          viewMode={viewMode}
          filtered={Boolean(selectedDate) || kindFilter !== "all"}
          header={false}
        />
      </section>
    </div>
  );
}
