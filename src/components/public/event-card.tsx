import { ArrowUpRight, ExternalLink, MapPin } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { cardClass } from "@/components/ui/card";
import {
  EventCountdown,
  EventStatusBadge,
} from "@/components/public/event-countdown";
import { AddToCalendar } from "@/components/public/add-to-calendar";
import { ShareButton } from "@/components/public/share-button";
import { StoryShareButton } from "@/components/public/story-share-button";
import type { PublicEvent } from "@/lib/data";
import {
  eventAnchor,
  eventIcsPath,
  eventMapsUrl,
  eventPagePath,
  googleCalendarUrl,
  outlookCalendarUrl,
} from "@/lib/agenda/calendar";
import { eventDateTile, formatEventSchedule } from "@/lib/utils/time";
import { isExternalHref, normalizeNotificationHref } from "@/lib/utils/url";
import { cn } from "@/lib/utils/cn";

/**
 * Kartu acara bergaya editorial modern dengan layout responsif berbasis container query:
 * saat lebar penuh (desktop tanpa pasangan Bento), detail acara dan blok
 * hitung mundur terbagi dua kolom seimbang tanpa ruang mati.
 */
export function EventCard({
  event,
  siteUrl,
  featured = false,
  past = false,
  album,
  className,
}: {
  event: PublicEvent;
  siteUrl: string;
  featured?: boolean;
  past?: boolean;
  album?: { slug: string; title: string } | null;
  className?: string;
}) {
  const tile = eventDateTile(event.starts_at);
  const relativePath = eventPagePath(event.id);
  const pageUrl = new URL(relativePath, siteUrl).toString();
  const safeHref = normalizeNotificationHref(event.url);
  const externalLink = safeHref ? isExternalHref(safeHref) : false;

  return (
    <article
      id={eventAnchor(event.id)}
      data-depth-tilt
      className={cardClass(
        "elevated",
        cn(
          "spatial-3d spatial-3d-slab @container scroll-mt-24 p-4",
          featured && "relative flex flex-col justify-between p-5 sm:p-6",
          className,
        ),
      )}
    >
      <div
        className={cn(
          "flex flex-col gap-4",
          featured && !past && "@min-[46rem]:flex-row @min-[46rem]:items-center @min-[46rem]:justify-between",
        )}
      >
        <div className="min-w-0 flex-1">
          <div className={cn("flex gap-3.5", featured && "sm:gap-4")}>
            <span
              data-liquid-jelly
              className={cn(
                "spatial-layer-mid glass-well w-14 shrink-0 self-start overflow-hidden rounded-2xl text-center leading-none select-none",
                featured && "sm:w-16",
              )}
              aria-hidden="true"
            >
              <span
                className={cn(
                  "block py-1 text-caption2 font-bold uppercase",
                  past
                    ? "bg-foreground/[0.06] text-muted dark:bg-white/[0.08]"
                    : "gloss bg-primary text-primary-foreground",
                )}
              >
                {tile.month}
              </span>
              <span className={cn("block py-2 text-title2 font-bold tabular-nums", past && "text-muted")}>
                {tile.day}
              </span>
            </span>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <h3
                  className={cn(
                    "font-display font-bold leading-snug tracking-tight",
                    featured ? "text-xl sm:text-title2" : "text-body",
                  )}
                >
                  {event.title}
                </h3>
                <EventStatusBadge event={event} />
              </div>
              <p className="text-muted mt-1 text-footnote">
                {formatEventSchedule(event.starts_at, event.ends_at)}
              </p>
              {event.location && (
                <a
                  href={eventMapsUrl(event.location)}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-liquid-jelly
                  title={`Buka lokasi ${event.location} di Peta`}
                  className="glass-pill-subtle text-foreground hover:text-primary-readable mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-1 text-caption1 font-medium transition-colors"
                >
                  <MapPin className="text-primary-readable h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{event.location}</span>
                  <ArrowUpRight className="text-muted h-3 w-3 shrink-0" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {event.description && (
            <p className="text-muted mt-3 max-w-[60ch] text-sm leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          )}
        </div>

        {!past && featured && (
          <div className="spatial-layer-front shrink-0 @min-[46rem]:min-w-[21rem]">
            <EventCountdown event={event} />
          </div>
        )}
      </div>

      <div className="spatial-layer-mid mt-4 flex flex-wrap items-center gap-1.5 border-t border-white/50 pt-3.5 dark:border-white/10 sm:gap-2">
        {!past && (
          <AddToCalendar
            icsHref={eventIcsPath(event.id)}
            googleHref={googleCalendarUrl(event, pageUrl)}
            outlookHref={outlookCalendarUrl(event, pageUrl)}
          />
        )}
        <ShareButton
          title={event.title}
          href={relativePath}
          variant="outlineSm"
          label="Bagikan"
        />
        <StoryShareButton
          variant="outlineSm"
          label="Story"
          spec={{
            kind: "event",
            siteName: new URL(siteUrl).hostname.replace(/^www\./, ""),
            title: event.title,
            scheduleLabel: formatEventSchedule(event.starts_at, event.ends_at),
            location: event.location,
            description: event.description,
            qrUrl: pageUrl,
            filename: `agenda-${event.id.slice(0, 8)}`,
          }}
        />
        {safeHref && (
          <a
            href={safeHref}
            {...(externalLink ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="motion-pressable glass-pill-subtle text-primary-readable inline-flex h-9 items-center gap-1 rounded-full px-3 text-xs font-semibold"
          >
            Info lengkap <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </a>
        )}
        {album && (
          <MotionLink
            href={`/album/${album.slug}`}
            className="motion-pressable glass-pill-subtle text-primary-readable inline-flex h-9 items-center rounded-full px-3 text-xs font-semibold"
          >
            Lihat album →
          </MotionLink>
        )}
      </div>
    </article>
  );
}
