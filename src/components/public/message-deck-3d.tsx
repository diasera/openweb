"use client";

import { ArrowUpRight } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { SpatialDeck3D } from "@/components/ui/spatial-deck-3d";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { prismGlowAccent } from "@/lib/utils/color";
import { MessageCard } from "./message-card";

/**
 * Panggung Pesan Anonim spasial terpusat (Pola Sarang Laba-Laba):
 * Dipakai bersama oleh section Beranda (`MessageBoard`) dan halaman `/pesan`
 * (`MessageFeedBrowser`) sehingga orbit spasial, geser sentuh, klik kartu
 * samping, dan navigasi keyboard 100% seragam.
 */
export function MessageDeck3D({
  messages,
  actionHref,
  actionLabel = "Lihat semua pesan",
}: {
  messages: PublicMessage[];
  actionHref?: string;
  actionLabel?: string;
}) {
  return (
    <SpatialDeck3D
      items={messages}
      getKey={(item) => item.id}
      getAccentColor={(item) => prismGlowAccent(item.id, 0.28)}
      getItemLabel={(item, idx) => {
        const preview = parseSongfessContent(item.content).text.slice(0, 40);
        return `Tampilkan pesan ke-${idx + 1} di depan: ${preview}`;
      }}
      ariaLabel="Panggung Pesan Anonim 3D"
      cardWidthClassName="w-[min(16.25rem,calc(100%-3.75rem))] sm:w-[20.75rem]"
      stageHeightClassName="min-h-[15.25rem] sm:min-h-[16.25rem]"
      renderCard={(item, { active }) => (
        <MessageCard message={item} compact deckActive={active} inDeck />
      )}
      footerAction={
        actionHref ? (
          <MotionLink
            href={actionHref}
            data-liquid-jelly
            className="motion-pressable glass-pill-subtle text-primary-readable inline-flex h-8 items-center gap-1 rounded-full px-3 text-xs font-semibold"
          >
            <span>{actionLabel}</span>
            <ArrowUpRight className="size-3.5" aria-hidden="true" />
          </MotionLink>
        ) : undefined
      }
    />
  );
}
