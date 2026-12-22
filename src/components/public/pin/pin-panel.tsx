import { MotionLink } from "@/components/motion";
import { MentionedMembers } from "@/components/public/mentioned-members";
import { PinMusicButton } from "@/components/public/music/pin-music-button";
import { PinComments } from "@/components/public/pin-comments";
import { ReactionBar } from "@/components/public/reaction-bar";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { RelativeTime } from "@/components/ui/relative-time";
import type { getComments, getContentReactions, PublicAlbum } from "@/lib/data";
import type { PinMusic } from "@/lib/music/types";
import type { MediaRow, MemberRow, SiteSettingsRow } from "@/lib/types/database";
import { cn } from "@/lib/utils/cn";
import { formatSiteDate } from "@/lib/utils/time";
import { buildQueryHref } from "@/lib/utils/url";
import styles from "./pin.module.css";

/** Semua keterangan sebuah Pin dalam satu panel: pengunggah, lagu, judul, anggota, reaksi, komentar. */
export function PinPanel({
  media,
  title,
  album,
  music,
  members,
  reactions,
  comments,
  settings,
}: {
  media: MediaRow;
  /** Judul turunan untuk h1; hanya tampil bila admin memberi judul. */
  title: string;
  album: PublicAlbum | null;
  music: PinMusic | null;
  members: readonly MemberRow[];
  reactions: Awaited<ReturnType<typeof getContentReactions>>;
  comments: Awaited<ReturnType<typeof getComments>>;
  settings: SiteSettingsRow;
}) {
  const uploader = media.uploader_name || "Anonim";
  const category = media.category && (
    <MotionLink
      href={buildQueryHref("/galeri", { category: media.category })}
      prefetch={false}
      className="shrink-0"
    >
      <Chip variant="softPrimary" className="motion-pressable">
        {media.category}
      </Chip>
    </MotionLink>
  );

  return (
    <div className={styles.card}>
      <div data-turning className={cn(styles.follow, styles.rise, "space-y-3.5")}>
        <div className="flex items-center gap-2.5">
          <Avatar name={uploader} size={40} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-subhead font-semibold">{uploader}</p>
            <p className="text-muted truncate text-caption1">
              <RelativeTime iso={media.created_at} />
              {/* Kapsul lagu memakai tempatnya; tanggal lengkap tetap di keterangan waktu. */}
              {!music && ` · ${formatSiteDate(media.created_at)}`}
            </p>
          </div>
          {music ? (
            <PinMusicButton
              track={music.track}
              startSeconds={music.startSeconds}
              autoplay
              titleOnly
              className="max-w-[60%] shrink-0"
            />
          ) : (
            category
          )}
        </div>

        {/* Setiap pin punya h1: judul admin bila ada, selain itu judul turunan
            (urutan di album, atau jenis · kategori · pengunggah · tanggal)
            khusus pembaca layar/mesin pencari. */}
        <h1
          className={
            media.title ? "font-display text-title1 font-bold text-balance" : "sr-only"
          }
        >
          {title}
        </h1>
        {media.caption && (
          <p className="text-muted text-subhead leading-relaxed">{media.caption}</p>
        )}

        {((music && category) || album) && (
          <div className="flex flex-wrap items-center gap-2">
            {music && category}
            {album && (
              <MotionLink
                href={`/album/${album.slug}`}
                prefetch={false}
                className={buttonClass({
                  variant: "secondary",
                  size: "sm",
                  className: "max-w-full gap-1.5",
                })}
              >
                <span className="text-muted">Album</span>
                <span className="truncate">{album.title}</span>
              </MotionLink>
            )}
          </div>
        )}

        <MentionedMembers members={members} settings={settings} compact />

        <ReactionBar
          kind="media"
          targetId={media.id}
          initialCounts={reactions.counts}
          available={reactions.available}
          demo={reactions.demo}
        />

        <PinComments
          mediaId={media.id}
          allowComments={media.allow_comments}
          initialComments={comments.comments}
          totalCount={comments.total}
        />
      </div>
    </div>
  );
}
