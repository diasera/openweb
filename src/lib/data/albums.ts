import { cache } from "react";
import { createPublicSupabase, isSupabaseConfigured } from "@/lib/supabase/public";
import type { AlbumRow, AlbumSummaryRow } from "@/lib/types/database";
import { isUuid } from "@/lib/utils/id";
import { albumPositions, type MediaSeoContext } from "@/lib/seo/media";
import { DEMO_ALBUMS, DEMO_MEDIA } from "./demo";
import { ALBUM_PEER_LIMIT, getAlbumPeerLinks, type AlbumPeerLink } from "./media";
import { isLookupSlug, unwrapFeature } from "./read";

/** Album versi publik (tanpa id pembuat). */
export type PublicAlbum = Omit<AlbumRow, "created_by">;

const PUBLIC_ALBUM_COLUMNS =
  "id, slug, previous_slugs, title, description, event_id, created_at, updated_at" as const;

function demoSummaries(): AlbumSummaryRow[] {
  return DEMO_ALBUMS.map((album) => {
    const media = DEMO_MEDIA.filter((item) => item.album_id === album.id).toSorted(
      (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at),
    );
    const cover = media[0];
    return {
      id: album.id,
      slug: album.slug,
      title: album.title,
      description: album.description,
      event_id: album.event_id,
      created_at: album.created_at,
      updated_at: album.updated_at,
      media_count: media.length,
      cover_url: cover?.url || null,
      cover_type: cover?.type ?? null,
      latest_media_at: cover?.created_at ?? null,
    };
  });
}

/** Kartu album publik: jumlah media tampil + sampul media terbaru. */
export async function getAlbumSummaries(): Promise<AlbumSummaryRow[]> {
  if (!isSupabaseConfigured()) return demoSummaries();
  const data = unwrapFeature(
    "album-summaries",
    await createPublicSupabase().rpc("album_summaries"),
    [],
  );
  return data.map((row) => ({ ...row, media_count: Number(row.media_count) }));
}

/** Slug kanonis; slug lama (album diganti nama) dialihkan oleh halaman. */
export const getAlbumBySlug = cache(async (slug: string): Promise<PublicAlbum | null> => {
  if (!isSupabaseConfigured()) {
    return DEMO_ALBUMS.find((album) => album.slug === slug) ?? null;
  }
  const sb = createPublicSupabase();
  const exact = unwrapFeature(
    "album-by-slug",
    await sb.from("albums").select(PUBLIC_ALBUM_COLUMNS).eq("slug", slug).maybeSingle(),
    null,
  );
  if (exact) return exact;
  if (!isLookupSlug(slug)) return null;
  return unwrapFeature(
    "album-by-previous-slug",
    await sb
      .from("albums")
      .select(PUBLIC_ALBUM_COLUMNS)
      .contains("previous_slugs", [slug])
      .limit(1)
      .maybeSingle(),
    null,
  );
});

export const getAlbumById = cache(async (id: string): Promise<PublicAlbum | null> => {
  if (!isSupabaseConfigured()) {
    return DEMO_ALBUMS.find((album) => album.id === id) ?? null;
  }
  if (!isUuid(id)) return null;
  return unwrapFeature(
    "album-by-id",
    await createPublicSupabase()
      .from("albums")
      .select(PUBLIC_ALBUM_COLUMNS)
      .eq("id", id)
      .maybeSingle(),
    null,
  );
});

/** Album sebuah pin, tetangganya untuk navigasi, dan nomor urut stabil di album. */
export interface PinAlbum {
  album: PublicAlbum | null;
  peers: AlbumPeerLink[];
  /** Nomor urut tiap pin; kosong bila album melebihi batas baca tetangga. */
  positions: ReadonlyMap<string, number>;
  /** Konteks judul/deskripsi SEO untuk pin yang diminta. */
  seo: MediaSeoContext;
}

export const getPinAlbum = cache(
  async (albumId: string | null, mediaId: string): Promise<PinAlbum> => {
    const [album, peers] = albumId
      ? await Promise.all([getAlbumById(albumId), getAlbumPeerLinks(albumId)])
      : [null, []];
    if (!album) return { album: null, peers: [], positions: new Map(), seo: {} };
    // Daftar yang terpotong batas baca memberi nomor yang salah; pin di album
    // sebesar itu memakai judul bertanggal saja.
    const positions =
      peers.length < ALBUM_PEER_LIMIT ? albumPositions(peers) : new Map<string, number>();
    return {
      album,
      peers,
      positions,
      seo: { albumTitle: album.title, albumPosition: positions.get(mediaId) ?? null },
    };
  },
);

/** Album tertaut untuk satu acara (1 query ringan tanpa scan seluruh ringkasan album). */
export const getAlbumForEvent = cache(
  async (eventId: string): Promise<PublicAlbum | null> => {
    if (!isSupabaseConfigured()) {
      return DEMO_ALBUMS.find((album) => album.event_id === eventId) ?? null;
    }
    if (!isUuid(eventId)) return null;
    return unwrapFeature(
      "album-by-event",
      await createPublicSupabase()
        .from("albums")
        .select(PUBLIC_ALBUM_COLUMNS)
        .eq("event_id", eventId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      null,
    );
  },
);

export type EventAlbumLink = {
  event_id: string;
  slug: string;
  title: string;
};

/** Peta tautan acara -> album tanpa menjalankan RPC agregasi sampul semua album. */
export async function getEventAlbumLinks(): Promise<EventAlbumLink[]> {
  if (!isSupabaseConfigured()) {
    return DEMO_ALBUMS.flatMap((album) =>
      album.event_id
        ? [{ event_id: album.event_id, slug: album.slug, title: album.title }]
        : [],
    );
  }
  const rows = unwrapFeature(
    "event-album-links",
    await createPublicSupabase()
      .from("albums")
      .select("event_id, slug, title")
      .not("event_id", "is", null)
      .order("created_at", { ascending: false }),
    [],
  );
  return rows.flatMap((row) =>
    row.event_id
      ? [{ event_id: row.event_id, slug: row.slug, title: row.title }]
      : [],
  );
}
