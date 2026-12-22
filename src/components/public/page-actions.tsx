"use client";

import { useRef, useState } from "react";
import { Download, Ellipsis, LoaderCircle, Share, Sparkles } from "lucide-react";
import { IconButton } from "@/components/ui/icon-button";
import { LiquidMenuItem, LiquidPopover } from "@/components/ui/liquid-popover";
import { useViewedMedia } from "@/lib/media/viewed-media";
import type { StoryCardSpec } from "@/lib/story-card";
import { ShareButton, useShareLink } from "./share-button";
import { StoryShareButton, useStoryShare } from "./story-share-button";

interface PageActionsProps {
  /** Bagikan tautan halaman ini. */
  share?: { title: string; href?: string };
  /** Kartu Story 9:16 halaman ini. */
  story?: StoryCardSpec;
}

/**
 * Aksi halaman di kapsul atas. Satu aksi tampil langsung sebagai tombol;
 * dua aksi atau lebih dirangkum dalam menu ⋯ agar kapsul tetap lega. Di
 * halaman Pin menu itu juga menawarkan unduhan foto yang sedang dilihat.
 */
export function PageActions({ share, story }: PageActionsProps) {
  if (share && story) return <PageActionsMenu share={share} story={story} />;
  if (share) return <ShareButton title={share.title} href={share.href} />;
  if (story) return <StoryShareButton spec={story} variant="icon" />;
  return null;
}

function PageActionsMenu({ share, story }: Required<PageActionsProps>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const shareLink = useShareLink();
  const storyShare = useStoryShare(story);
  const viewed = useViewedMedia();
  const close = () => setOpen(false);

  return (
    <>
      <IconButton
        ref={triggerRef}
        onClick={() => setOpen((value) => !value)}
        aria-label={storyShare.busy ? "Menyiapkan Kartu Story" : "Aksi lainnya"}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-busy={storyShare.busy || undefined}
      >
        {storyShare.busy ? (
          <LoaderCircle className="size-4.5 animate-spin" aria-hidden="true" />
        ) : (
          <Ellipsis className="size-5" aria-hidden="true" />
        )}
      </IconButton>

      <LiquidPopover
        open={open}
        onClose={close}
        anchorRef={triggerRef}
        align="end"
        minWidth={208}
        role="menu"
        ariaLabel="Aksi halaman"
      >
        {viewed && (
          <LiquidMenuItem
            href={viewed.downloadHref}
            icon={<Download className="size-4.5 shrink-0" aria-hidden="true" />}
            onSelect={close}
          >
            {viewed.type === "video" ? "Unduh video ini" : "Unduh foto ini"}
          </LiquidMenuItem>
        )}
        <LiquidMenuItem
          icon={<Share className="size-4.5 shrink-0" aria-hidden="true" />}
          onSelect={() => {
            // Lembar bagikan perangkat wajib dipanggil langsung dari ketukan.
            void shareLink(share);
            close();
          }}
        >
          Bagikan tautan
        </LiquidMenuItem>
        <LiquidMenuItem
          icon={<Sparkles className="size-4.5 shrink-0" aria-hidden="true" />}
          disabled={storyShare.busy}
          onSelect={() => {
            void storyShare.share();
            close();
          }}
        >
          Kartu Story 9:16
        </LiquidMenuItem>
      </LiquidPopover>
    </>
  );
}
