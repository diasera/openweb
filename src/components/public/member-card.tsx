import { Avatar } from "@/components/ui/avatar";
import { Chip } from "@/components/ui/chip";
import { cardClass } from "@/components/ui/card";
import type { MemberRow } from "@/lib/types/database";
import { MotionLink, SharedMorph } from "@/components/motion";
import { memberProfilePath } from "@/lib/members/slug";

/** Kartu direktori reusable: avatar, nama, nomor identitas, dan peran yang jelas. */
export function MemberCard({
  member,
  roleOverride,
  enableMorph = true,
}: {
  member: MemberRow;
  /** Label peran khusus saat ditampilkan pada seksi pengurus/admin. */
  roleOverride?: string;
  enableMorph?: boolean;
}) {
  const displayRole = roleOverride?.trim() || member.position?.trim() || null;

  return (
    <MotionLink
      href={memberProfilePath(member)}
      className={cardClass(
        "interactive",
        "group flex flex-col items-center gap-2.5 p-4 text-center sm:p-5",
      )}
    >
      <SharedMorph name={`member-${member.slug}`} enabled={enableMorph}>
        <span className="rounded-full transition-transform duration-300 ease-(--motion-spring-snappy) group-hover:-translate-y-0.5">
          <Avatar
            name={member.name}
            src={member.photo_url}
            size={68}
            ring={member.is_pengurus}
            reserveRingSpace
          />
        </span>
      </SharedMorph>
      <div className="min-w-0 w-full">
        <p className="font-display line-clamp-2 font-bold leading-snug break-words">{member.name}</p>
        {member.nim && (
          <p className="text-muted mt-0.5 truncate text-xs tabular-nums">{member.nim}</p>
        )}
      </div>
      {displayRole && (
        <Chip variant={member.is_pengurus ? "softPrimary" : "soft"}>
          {displayRole}
        </Chip>
      )}
    </MotionLink>
  );
}
