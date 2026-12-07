"use client";

import { ArrowUpRight } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { SpatialDeck3D } from "@/components/ui/spatial-deck-3d";
import type { PublicMessage } from "@/lib/data";
import { parseSongfessContent } from "@/lib/messages/songfess";
import { MessageCard } from "./message-card";

/**
 * Panggung 3D/4D Pesan Anonim terpusat (Pola Sarang Laba-Laba):
 * Dipakai bersama oleh section Beranda (`MessageBoard`) dan halaman `/pesan`
 * (`MessageFeedBrowser`) sehingga perilaku orbit 3D, geser sentuh, klik kartu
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
      getItemLabel={(item, idx) => {
        const preview = parseSongfessContent(item.content).text.slice(0, 40);
        return `Tampilkan pesan ke-${idx + 1} di depan: ${preview}`;
      }}
      ariaLabel="Panggung Pesan Anonim 3D"
      cardWidthClassName="w-[15.25rem] sm:w-[19.5rem]"
      stageHeightClassName="min-h-[15rem] sm:min-h-[16rem]"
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
