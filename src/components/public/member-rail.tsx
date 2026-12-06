"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import type { MemberRow } from "@/lib/types/database";
import { MotionLink, SharedMorph, staggerDelay } from "@/components/motion";
import { memberProfilePath } from "@/lib/members/slug";
import { cn } from "@/lib/utils/cn";

/**
 * Baris anggota (scroll horizontal) dengan tepi memudar + tombol geser cepat
 * untuk pengguna mouse di desktop. Peran anggota biasa dinetralkan (muted)
 * sementara pengurus/pengelola mendapat cincin & warna aksen agar hierarki jelas.
 */
export function MemberRail({ members }: { members: MemberRow[] }) {
  const scrollerRef = useRef<HTMLDivElement>(null);

  function scrollByDir(dir: -1 | 1) {
    const el = scrollerRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * Math.max(260, el.clientWidth * 0.65), behavior: "smooth" });
  }

  return (
    <div className="group/rail relative">
      <div
        ref={scrollerRef}
        className="motion-horizontal-scroll no-scrollbar edge-fade-x -mx-4 flex scroll-px-4 gap-2.5 overflow-x-auto px-4 pb-2 pt-1 sm:gap-3.5 lg:-mx-6 lg:scroll-px-6 lg:px-6"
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
                <span className="transition-transform duration-500 ease-(--motion-spring-snappy) group-hover:-translate-y-1">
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
      </div>

      {members.length > 6 && (
        <>
          <button
            type="button"
            onClick={() => scrollByDir(-1)}
            aria-label="Geser daftar anggota ke kiri"
            className="glass-button text-foreground absolute -left-2 top-6 hidden size-9 place-items-center rounded-full opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid"
          >
            <ChevronLeft className="size-4.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => scrollByDir(1)}
            aria-label="Geser daftar anggota ke kanan"
            className="glass-button text-foreground absolute -right-2 top-6 hidden size-9 place-items-center rounded-full opacity-0 transition-opacity duration-200 group-hover/rail:opacity-100 focus-visible:opacity-100 lg:grid"
          >
            <ChevronRight className="size-4.5" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  );
}
