import { ChevronDown } from "lucide-react";
import { MotionLink } from "@/components/motion";
import { Avatar } from "@/components/ui/avatar";
import { cardClass } from "@/components/ui/card";
import { summarizeNames } from "@/lib/members/names";
import { memberProfilePath } from "@/lib/members/slug";
import { getContentLabels, toDisplayLabel } from "@/lib/site-config";
import type { MemberRow, SiteSettingsRow } from "@/lib/types/database";
import { cn } from "@/lib/utils/cn";

/** Avatar yang bertumpuk di baris ringkas; sisanya cukup disebut jumlahnya. */
const STACKED_AVATARS = 4;

/**
 * Daftar anggota yang ditandai pada pin galeri atau artikel blog.
 * Menghubungkan dua arah antara konten dan halaman `/profil/[slug]`.
 * `compact` merangkumnya menjadi satu baris yang bisa dibuka (halaman Pin).
 */
export function MentionedMembers({
  members,
  settings,
  compact = false,
  className,
}: {
  members: readonly MemberRow[];
  settings: Pick<SiteSettingsRow, "content_labels" | "locale">;
  compact?: boolean;
  className?: string;
}) {
  if (members.length === 0) return null;
  const labels = getContentLabels(settings);
  const memberLabel = toDisplayLabel(labels.memberPlural, settings.locale);

  return (
    <section aria-label={`${memberLabel} dalam konten ini`} className={className}>
      {compact ? (
        <details className="group/members">
          <summary className="flex min-h-9 cursor-pointer list-none items-center gap-2.5 rounded-full text-sm [&::-webkit-details-marker]:hidden">
            <span className="flex" aria-hidden="true">
              {members.slice(0, STACKED_AVATARS).map((member) => (
                <Avatar
                  key={member.id}
                  name={member.name}
                  src={member.photo_url}
                  size={30}
                  className="ring-surface rounded-full ring-2 not-first:-ml-2"
                />
              ))}
            </span>
            <span className="min-w-0 truncate font-medium">
              <span className="text-muted">Bersama</span>{" "}
              {summarizeNames(members.map((member) => member.name))}
            </span>
            <ChevronDown
              className="text-muted size-4 shrink-0 transition-transform duration-200 group-open/members:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <MemberLinks members={members} className="mt-2.5" />
        </details>
      ) : (
        <>
          <p className="text-muted mb-2 text-xs font-semibold uppercase tracking-wider">
            {memberLabel} terkait
          </p>
          <MemberLinks members={members} />
        </>
      )}
    </section>
  );
}

function MemberLinks({
  members,
  className,
}: {
  members: readonly MemberRow[];
  className?: string;
}) {
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {members.map((member) => (
        <MotionLink
          key={member.id}
          href={memberProfilePath(member)}
          prefetch={false}
          className={cardClass(
            "interactive",
            "inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pr-3.5 pl-1.5",
          )}
        >
          <Avatar
            name={member.name}
            src={member.photo_url}
            size={26}
            ring={member.is_pengurus}
          />
          <span className="min-w-0 truncate text-xs font-semibold">
            {member.name}
          </span>
          {member.position && (
            <span className="text-muted hidden truncate text-caption2 sm:inline">
              · {member.position}
            </span>
          )}
        </MotionLink>
      ))}
    </div>
  );
}
