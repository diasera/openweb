"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Search, X, type LucideIcon } from "lucide-react";
import { ThemeToggle } from "@/components/public/theme-toggle";
import { MusicQuickButton } from "@/components/public/music";
import { SiteLogo } from "@/components/public/site-logo";
import {
  DESTINATION_ICONS,
  destinationIcon,
} from "@/components/public/destination-icons";
import { MotionLink, useAppMotion } from "@/components/motion";
import { iconButtonClass } from "@/components/ui/icon-button";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { Skeleton, SkeletonScreen, skeletonWave } from "@/components/ui/skeleton";
import { ApiError, requestJson } from "@/lib/api/client";
import { isAppPathActive, type AppQuickLink } from "@/lib/navigation/app-routes";
import { cn } from "@/lib/utils/cn";
import type { SiteSearchResult } from "@/lib/data";
import type {
  IslandAnnouncement,
  IslandBrand,
  IslandEvent,
} from "../dynamic-island.types";
import {
  IslandAnnouncementCard,
  useUnreadAnnouncement,
} from "./announcement-activity";
import { IslandEventCard } from "./event-activity";
import styles from "../dynamic-island.module.css";

/** Ubin yang membawa titik "ada yang baru" dari pengumuman terakhir. */
const NOTIFICATIONS_HREF = "/notifikasi";

const KIND_ORDER: ReadonlyArray<SiteSearchResult["kind"]> = [
  "media",
  "blog",
  "member",
  "event",
  "album",
];

const KIND_LABEL: Record<SiteSearchResult["kind"], string> = {
  media: "Media",
  blog: "Artikel",
  member: "Anggota",
  album: "Album",
  event: "Agenda",
};

const KIND_ICON: Record<SiteSearchResult["kind"], LucideIcon> = {
  media: DESTINATION_ICONS["/galeri"],
  blog: DESTINATION_ICONS["/blog"],
  member: DESTINATION_ICONS["/anggota"],
  album: DESTINATION_ICONS["/album"],
  event: DESTINATION_ICONS["/agenda"],
};

type KindFilter = "all" | SiteSearchResult["kind"];

/** Panel cepat hasil ketuk kapsul: tujuan di luar bilah tab + kontrol Musik & Tema.
 *  Saat diketik, panel berubah jadi pencarian cepat — hasil instan lintas konten
 *  dengan dukungan navigasi panah keyboard dan penyaring kategori cepat. */
export function ExpandedRouteView({
  brand,
  links,
  event,
  announcement = null,
  onNavigate,
  autoFocusSearch = false,
}: {
  brand: IslandBrand;
  /** Tujuan yang tidak ada di bilah tab (`getAppQuickLinks`). */
  links: readonly AppQuickLink[];
  event: IslandEvent | null;
  announcement?: IslandAnnouncement | null;
  onNavigate: () => void;
  /** Dibuka dari tombol Cari/pintasan: kursor langsung di kolom pencarian. */
  autoFocusSearch?: boolean;
}) {
  const pathname = usePathname();
  const { navigate } = useAppMotion();
  const { unread: hasUnreadAnnouncement } = useUnreadAnnouncement(announcement);
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsListRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SiteSearchResult[]>([]);
  // Kata kunci yang hasilnya sedang ditampilkan. Selama berbeda dengan input
  // (debounce + request), panel menunjukkan kerangka — tidak pernah sempat
  // menampilkan "Tidak ada hasil" sebelum pencarian benar-benar berjalan.
  const [resultsFor, setResultsFor] = useState("");
  const [searchError, setSearchError] = useState<string | null>(null);
  const [kindFilter, setKindFilter] = useState<KindFilter>("all");
  const [selection, setSelection] = useState<{ key: string; index: number }>({
    key: "",
    index: 0,
  });

  const trimmed = query.trim();
  const searchActive = trimmed.length >= 2;
  const searching = searchActive && resultsFor !== trimmed;

  const rawResults = useMemo(
    () => (searchActive ? results : []),
    [results, searchActive],
  );

  const availableKinds = useMemo(() => {
    const counts = new Map<SiteSearchResult["kind"], number>();
    for (const item of rawResults) {
      counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
    }
    return KIND_ORDER.filter((kind) => (counts.get(kind) ?? 0) > 0).map((kind) => ({
      kind,
      count: counts.get(kind) ?? 0,
    }));
  }, [rawResults]);

  const effectiveKind: KindFilter =
    kindFilter !== "all" && availableKinds.some((entry) => entry.kind === kindFilter)
      ? kindFilter
      : "all";

  const searchFilterOptions = useMemo(
    () => [
      { value: "all" as KindFilter, label: `Semua (${rawResults.length})` },
      ...availableKinds.map(({ kind, count }) => ({
        value: kind as KindFilter,
        label: `${KIND_LABEL[kind]} (${count})`,
      })),
    ],
    [availableKinds, rawResults.length],
  );

  const visibleResults = useMemo(
    () =>
      effectiveKind === "all"
        ? rawResults
        : rawResults.filter((item) => item.kind === effectiveKind),
    [effectiveKind, rawResults],
  );

  const selectionScopeKey = `${trimmed}:${effectiveKind}`;
  const selectedIndex =
    selection.key === selectionScopeKey && visibleResults.length > 0
      ? Math.min(selection.index, visibleResults.length - 1)
      : 0;

  useEffect(() => {
    if (autoFocusSearch) inputRef.current?.focus({ preventScroll: true });
  }, [autoFocusSearch]);

  // Debounce + abort: satu permintaan terakhir yang menang.
  useEffect(() => {
    if (!searchActive) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await requestJson<{ results?: SiteSearchResult[] }>(
          `/api/search?q=${encodeURIComponent(trimmed)}`,
          { signal: controller.signal },
          "Pencarian gagal. Coba lagi sebentar.",
        );
        if (controller.signal.aborted) return;
        setResults(data.results ?? []);
        setSearchError(null);
      } catch (error) {
        if (controller.signal.aborted) return;
        setResults([]);
        setSearchError(
          error instanceof ApiError
            ? error.message
            : "Tidak dapat terhubung. Periksa koneksi lalu coba lagi.",
        );
      }
      setResultsFor(trimmed);
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmed, searchActive]);

  function moveSelection(nextIndex: number) {
    if (visibleResults.length === 0) return;
    const clamped =
      ((nextIndex % visibleResults.length) + visibleResults.length) %
      visibleResults.length;
    setSelection({ key: selectionScopeKey, index: clamped });
    requestAnimationFrame(() => {
      const node = resultsListRef.current?.querySelector<HTMLElement>(
        `[data-result-index="${clamped}"]`,
      );
      node?.scrollIntoView({ block: "nearest" });
    });
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!searchActive || visibleResults.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveSelection(selectedIndex + 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      moveSelection(selectedIndex - 1);
    } else if (event.key === "Home" && event.ctrlKey) {
      event.preventDefault();
      moveSelection(0);
    } else if (event.key === "End" && event.ctrlKey) {
      event.preventDefault();
      moveSelection(visibleResults.length - 1);
    }
  }

  const tiles = links.map((link) => ({
    ...link,
    icon: destinationIcon(link.href),
    active: isAppPathActive(pathname, link.href),
    unread: link.href === NOTIFICATIONS_HREF && hasUnreadAnnouncement,
  }));

  const activeOptionId =
    searchActive && visibleResults[selectedIndex]
      ? `quick-search-opt-${visibleResults[selectedIndex]!.kind}-${visibleResults[selectedIndex]!.id}`
      : undefined;

  return (
    <div className={styles.panel} role="dialog" aria-label="Panel cepat situs">
      <div className={styles.panelHeader}>
        <SiteLogo name={brand.siteName} url={brand.logoUrl} size={44} />
        <div className="min-w-0 flex-1">
          <p className={cn(styles.panelBrand, "font-display truncate")}>{brand.siteName}</p>
          {brand.tagline && <p className={styles.panelTagline}>{brand.tagline}</p>}
        </div>
        <button
          type="button"
          onClick={onNavigate}
          aria-label="Tutup panel cepat"
          className={iconButtonClass("shrink-0")}
        >
          <X className="size-4.5" aria-hidden="true" />
        </button>
      </div>

      {/* Pencarian cepat: media, artikel, anggota, album, dan agenda. */}
      <form
        className={styles.panelSearchForm}
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const chosen = visibleResults[selectedIndex] ?? visibleResults[0];
          if (chosen) {
            onNavigate();
            navigate(chosen.href);
          } else {
            inputRef.current?.blur();
          }
        }}
      >
        <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
        <input
          id="quick-search"
          name="q"
          ref={inputRef}
          type="search"
          role="combobox"
          aria-expanded={searchActive}
          aria-autocomplete="list"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={handleSearchKeyDown}
          placeholder="Cari foto, artikel, anggota, agenda…"
          aria-label="Cari di situs"
          aria-activedescendant={activeOptionId}
          aria-controls={searchActive ? "quick-search-results" : undefined}
          autoComplete="off"
          enterKeyHint="go"
          className={styles.panelSearchInput}
        />
        {!query && (
          <kbd
            aria-hidden="true"
            className="border-border text-muted hidden shrink-0 rounded-md border px-1.5 py-0.5 font-sans text-[10px] font-semibold pointer-fine:inline-block"
          >
            ⌘K
          </kbd>
        )}
      </form>

      {searchActive && availableKinds.length > 1 && (
        <LiquidPillScrubber
          role="tablist"
          ariaLabel="Filter jenis hasil pencarian"
          size="xs"
          scrollable
          className="mb-2 shrink-0"
          value={effectiveKind}
          onChange={setKindFilter}
          options={searchFilterOptions}
        />
      )}

      <div className={styles.panelBody}>
        {!searchActive && announcement && (
          <IslandAnnouncementCard
            announcement={announcement}
            onNavigate={onNavigate}
          />
        )}
        {!searchActive && event && (
          <IslandEventCard event={event} onNavigate={onNavigate} />
        )}

        {searchActive ? (
          <div
            id="quick-search-results"
            ref={resultsListRef}
            role="listbox"
            aria-label="Hasil pencarian situs"
            className={cn(
              styles.panelResults,
              "transition-opacity",
              searching && visibleResults.length > 0 && "opacity-60",
            )}
            aria-live="polite"
            aria-busy={searching}
          >
            {searching && visibleResults.length === 0 ? (
              <SkeletonScreen label="Mencari…" className="space-y-1.5">
                {[0, 1, 2].map((index) => (
                  <Skeleton key={index} className="h-[3.1rem] rounded-2xl" style={skeletonWave(index)} />
                ))}
              </SkeletonScreen>
            ) : !searching && searchError ? (
              <p className="text-danger px-2 py-3 text-center text-sm">
                {searchError}
              </p>
            ) : !searching && visibleResults.length === 0 ? (
              <p className="text-muted px-2 py-3 text-center text-sm">
                Tidak ada hasil untuk “{trimmed}”.
              </p>
            ) : (
              visibleResults.map((result, idx) => {
                const KindIcon = KIND_ICON[result.kind];
                const selected = idx === selectedIndex;
                return (
                  <MotionLink
                    key={`${result.kind}-${result.id}`}
                    id={`quick-search-opt-${result.kind}-${result.id}`}
                    role="option"
                    aria-selected={selected}
                    data-result-index={idx}
                    href={result.href}
                    onMouseEnter={() =>
                      setSelection({ key: selectionScopeKey, index: idx })
                    }
                    onClick={onNavigate}
                    className={cn(
                      styles.panelResult,
                      selected && styles.panelResultSelected,
                    )}
                  >
                    <KindIcon className="size-4.5 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{result.title}</span>
                      {result.subtitle && (
                        <span className="text-muted block truncate text-xs font-medium">
                          {result.subtitle}
                        </span>
                      )}
                    </span>
                    <span className={styles.panelResultKind}>{KIND_LABEL[result.kind]}</span>
                  </MotionLink>
                );
              })
            )}
          </div>
        ) : (
          <nav className={styles.panelGrid} aria-label="Navigasi cepat">
            {tiles.map((tile) => (
              <MotionLink
                key={tile.href}
                href={tile.href}
                onClick={onNavigate}
                aria-current={tile.active ? "page" : undefined}
                className={cn(
                  "motion-pressable relative",
                  styles.panelLink,
                  tile.active && styles.panelLinkActive,
                )}
              >
                <tile.icon className="size-4.5 shrink-0" aria-hidden="true" />
                <span className="line-clamp-2 text-center break-words">{tile.label}</span>
                {tile.unread && (
                  <>
                    <span className={styles.bellDot} aria-hidden="true" />
                    <span className="sr-only">, ada yang baru</span>
                  </>
                )}
              </MotionLink>
            ))}
          </nav>
        )}
      </div>

      <div className={styles.panelControls}>
        <MusicQuickButton />
        <ThemeToggle />
      </div>
    </div>
  );
}
