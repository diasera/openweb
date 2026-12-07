"use client";

import { Avatar } from "@/components/ui/avatar";
import { HorizontalRail } from "@/components/ui/horizontal-rail";
import type { MemberRow } from "@/lib/types/database";
import { MotionLink, SharedMorph, staggerDelay } from "@/components/motion";
import { memberProfilePath } from "@/lib/members/slug";
import { cn } from "@/lib/utils/cn";

/**
 * Baris anggota (scroll horizontal) memakai `HorizontalRail` bersama (Pola Sarang
 * Laba-Laba) dengan panah kiri/kanan edge-aware & scroll-snap halus. Peran anggota
 * biasa dinetralkan (muted) sementara pengurus mendapat cincin & warna aksen.
 */
export function MemberRail({ members }: { members: MemberRow[] }) {
  return (
    <HorizontalRail
      showArrows={members.length > 5}
      arrowTopClassName="top-6"
      prevLabel="Geser daftar anggota ke kiri"
      nextLabel="Geser daftar anggota ke kanan"
      trackClassName="-mx-4 scroll-px-4 gap-2.5 px-4 pb-2 pt-1 sm:gap-3.5 lg:-mx-6 lg:scroll-px-6 lg:px-6"
    >
      {members.map((m, index) => {
        const isLeader = Boolean(m.is_pengurus);
        return (
          <MotionLink
            key={m.id}
            href={memberProfilePath(m)}
            title={m.name}
            className="group animate-rise motion-pressable flex w-17 shrink-0 flex-col items-center gap-1.5 rounded-2xl sm:w-21"
            style={{ animationDelay: staggerDelay(index) }}
          >
            <SharedMorph name={`member-${m.slug}`}>
              <span className="rounded-full transition-transform duration-500 ease-(--motion-spring-snappy) group-hover:-translate-y-1.5 group-hover:scale-[1.06] group-hover:drop-shadow-[0_12px_16px_rgb(15_23_42/0.24)]">
                <Avatar
                  name={m.name}
                  src={m.photo_url}
                  size={56}
                  ring={isLeader}
                  reserveRingSpace
                  sizeClassName="h-12 w-12 sm:size-14"
                  initialsClassName="text-lg sm:text-title2"
                />
              </span>
            </SharedMorph>
            <span className="line-clamp-2 w-full text-center text-xs font-semibold leading-tight break-words">
              {m.name}
            </span>
            {m.position && (
              <span
                className={cn(
                  "-mt-0.5 w-full truncate text-center text-caption2",
                  isLeader
                    ? "text-primary-readable font-semibold"
                    : "text-muted font-medium",
                )}
              >
                {m.position}
              </span>
            )}
          </MotionLink>
        );
      })}
    </HorizontalRail>
  );
}
