"use client";

import { useState } from "react";
import { Check, Plus, UserPlus, X } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { SearchInput } from "@/components/ui/search-input";
import {
  MAX_MEMBER_TAGS,
  filterMembersByQuery,
  suggestMemberTags,
  type TaggableMember,
} from "@/lib/members/tags";
import { cn } from "@/lib/utils/cn";

/**
 * Tandai anggota pada Pin: chip anggota terpilih, tombol "Tandai" yang
 * membuka sheet kaca berisi pencarian + grid avatar, dan saran sekali ketuk
 * dari nama yang disebut di judul/caption. Dipakai Buat Pin dan Edit postingan.
 */
export function MemberTagPicker({
  id,
  members,
  value,
  onChange,
  textValues,
  noun,
  disabled = false,
}: {
  /** ID tombol "Tandai"; label field menunjuk ke sini. */
  id: string;
  members: readonly TaggableMember[];
  value: readonly string[];
  onChange: (ids: string[]) => void;
  /** Teks pin (judul, caption) sumber saran tag. */
  textValues: unknown[];
  /** Sebutan anggota dari pengaturan situs, mis. "anggota". */
  noun: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const taggedIds = new Set(value);
  const byId = new Map(members.map((member) => [member.id, member]));
  const tagged = value.flatMap((memberId) => byId.get(memberId) ?? []);
  const full = value.length >= MAX_MEMBER_TAGS;
  const suggestions = full ? [] : suggestMemberTags(members, textValues, taggedIds).slice(0, 6);
  const visible = filterMembersByQuery(members, query);

  const add = (memberId: string) => {
    if (!taggedIds.has(memberId) && !full) onChange([...value, memberId]);
  };
  const remove = (memberId: string) => onChange(value.filter((item) => item !== memberId));
  const toggle = (memberId: string) => (taggedIds.has(memberId) ? remove(memberId) : add(memberId));

  if (members.length === 0) return null;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        {tagged.map((member) => (
          <span
            key={member.id}
            className="glass-pill-subtle inline-flex max-w-full items-center gap-1.5 rounded-full py-1 pr-1 pl-1"
          >
            <Avatar name={member.name} src={member.photo_url} size={22} ring={member.is_pengurus} />
            <span className="min-w-0 truncate text-xs font-semibold">{member.name}</span>
            <button
              type="button"
              onClick={() => remove(member.id)}
              disabled={disabled}
              aria-label={`Hapus tanda ${member.name}`}
              className="motion-pressable text-muted hover:text-foreground grid size-6 shrink-0 place-items-center rounded-full disabled:opacity-50"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        ))}
        <Button
          id={id}
          type="button"
          variant="glass"
          size="sm"
          disabled={disabled}
          onClick={() => {
            // Selalu mulai dari daftar lengkap, bukan sisa pencarian sebelumnya.
            setQuery("");
            setOpen(true);
          }}
          className="h-8 gap-1.5 px-3 text-xs"
        >
          <UserPlus className="size-3.5" aria-hidden="true" />
          {tagged.length > 0 ? "Ubah" : "Tandai"}
        </Button>
      </div>

      {suggestions.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-muted text-caption2">Disebut di teks:</span>
          {suggestions.map((member) => (
            <button
              key={member.id}
              type="button"
              disabled={disabled}
              onClick={() => add(member.id)}
              aria-label={`Tandai ${member.name}`}
              className="motion-pressable border-primary/25 bg-primary/10 text-primary-readable inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-caption2 font-semibold disabled:opacity-50"
            >
              <Plus className="size-3" aria-hidden="true" />
              {member.name}
            </button>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={`Tandai ${noun}`}>
        <div className="space-y-3">
          <SearchInput
            value={query}
            onChange={setQuery}
            label={`Cari ${noun}`}
            placeholder={`Cari nama atau jabatan…`}
            maxLength={60}
          />
          <p className="text-muted text-caption1" aria-live="polite">
            {full
              ? `Batas ${MAX_MEMBER_TAGS} ${noun} tercapai.`
              : `${value.length} dipilih · ketuk untuk menandai atau melepas.`}
          </p>
          {visible.length === 0 ? (
            <p className="text-muted py-6 text-center text-subhead">Tidak ada yang cocok.</p>
          ) : (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {visible.map((member) => {
                const selected = taggedIds.has(member.id);
                return (
                  <li key={member.id}>
                    <button
                      type="button"
                      aria-label={member.name}
                      aria-pressed={selected}
                      disabled={disabled || (!selected && full)}
                      onClick={() => toggle(member.id)}
                      className={cn(
                        "motion-pressable flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 text-center transition-colors disabled:opacity-45",
                        selected
                          ? "bg-primary/12 ring-primary/40 ring-1"
                          : "hover:bg-foreground/[0.04] dark:hover:bg-white/[0.05]",
                      )}
                    >
                      <span className="relative">
                        <Avatar name={member.name} src={member.photo_url} size={52} ring={member.is_pengurus} />
                        {selected && (
                          <span className="bg-primary text-primary-foreground absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full ring-2 ring-bg">
                            <Check className="size-3" strokeWidth={3} aria-hidden="true" />
                          </span>
                        )}
                      </span>
                      <span className="line-clamp-2 w-full text-caption1 leading-tight font-semibold">
                        {member.name}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <Button type="button" className="w-full" onClick={() => setOpen(false)}>
            Selesai
          </Button>
        </div>
      </Modal>
    </div>
  );
}
