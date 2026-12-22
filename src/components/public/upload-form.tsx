"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CrystalGlass } from "@/components/ui/crystal-glass";
import {
  GroupedField,
  GroupLabel,
  groupedInputClass,
} from "@/components/ui/grouped-field";
import { IconPlate } from "@/components/ui/icon-plate";
import { LiquidBanner } from "@/components/ui/liquid-banner";
import { LiquidPillScrubber } from "@/components/ui/liquid-pill-scrubber";
import { MenuGroup } from "@/components/ui/menu-row";
import { ToggleRow } from "@/components/ui/toggle-row";
import { useToast } from "@/components/ui/toast";
import { MEDIA_CATEGORIES } from "@/lib/categories";
import { MEDIA_METADATA_LIMITS } from "@/lib/media/metadata";
import { isRetryableApiError, postJson } from "@/lib/api/client";
import { UPLOAD_LIMITS } from "@/lib/constants";
import { useDraftUploads } from "@/lib/hooks/use-draft-uploads";
import { useUnsavedChangesGuard } from "@/lib/hooks/use-form-dirty";
import { useMediaDrafts } from "@/lib/hooks/use-media-drafts";
import { usePinMusicFile } from "@/lib/hooks/use-pin-music-file";
import type { PinFormOptions } from "@/lib/media/pin-form-options";
import { pinMusicPayload } from "@/lib/music/pin-music";
import type { PinMusic } from "@/lib/music/types";
import { SHARE_TARGET, takeSharedPayload } from "@/lib/pwa/share-target";
import { cn } from "@/lib/utils/cn";
import { DraftPhotoEditor, MediaComposer, useAddMediaFiles } from "./media-composer";
import { MemberTagPicker } from "./member-tag-picker";
import { PinMusicPicker } from "./pin-music-picker";
import styles from "./media-composer.module.css";

const CAPTION_MAX = MEDIA_METADATA_LIMITS.caption;

type SubmitState = "idle" | "uploading" | "saving" | "sent" | "error";

/**
 * Buat Pin: pilih hingga 10 foto/video (carousel), edit per item secara
 * lokal, lalu unggah langsung ke Storage sebagai satu pin (pending untuk
 * publik, langsung tampil untuk admin). Anggota bisa ditandai dan musik bisa
 * dipasang, dari pustaka atau diunggah sendiri; semuanya ikut ditinjau admin
 * bersama pin pengunjung.
 */
export function UploadForm({ options }: { options: PinFormOptions }) {
  const { members, memberNoun, musicLibrary } = options;
  const router = useRouter();
  const { toast } = useToast();
  const drafts = useMediaDrafts(UPLOAD_LIMITS.mediaPerPost);
  const formRef = useRef<HTMLFormElement>(null);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [category, setCategory] = useState<string>(MEDIA_CATEGORIES[0]);
  const [allowComments, setAllowComments] = useState(true);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [music, setMusic] = useState<PinMusic | null>(null);
  const musicFile = usePinMusicFile({
    library: musicLibrary.tracks,
    value: music,
    onChange: setMusic,
  });
  const captionLength = caption.length;
  const [state, setState] = useState<SubmitState>("idle");
  const [note, setNote] = useState("");
  const uploads = useDraftUploads();
  const busy = state === "uploading" || state === "saving";
  const hasUnsavedDraft =
    state !== "sent" &&
    (drafts.items.length > 0 || captionLength > 0 || memberIds.length > 0 || music !== null);
  useUnsavedChangesGuard(hasUnsavedDraft);
  const getEditButton = useCallback(() => editButtonRef.current, []);
  const addFiles = useAddMediaFiles(drafts, setActiveIndex);

  // Dibuka dari menu "Bagikan" galeri HP (Web Share Target): pakai file titipan SW.
  useEffect(() => {
    const url = new URL(window.location.href);
    const shared = url.searchParams.get(SHARE_TARGET.resultParam);
    if (!shared) return;
    url.searchParams.delete(SHARE_TARGET.resultParam);
    window.history.replaceState(window.history.state, "", url.pathname + url.search);
    if (shared !== "1") {
      toast.error("File dari galeri belum bisa diterima. Pilih manual lewat tombol Galeri.");
      return;
    }
    void takeSharedPayload()
      .then(({ files, title, text }) => {
        const form = formRef.current;
        if (form && title) {
          const titleEl = form.querySelector<HTMLInputElement>("[name=title]");
          if (titleEl && !titleEl.value) {
            titleEl.value = title.slice(0, MEDIA_METADATA_LIMITS.title);
            setTitle(titleEl.value);
          }
        }
        if (form && text) {
          const captionEl = form.querySelector<HTMLTextAreaElement>("[name=caption]");
          if (captionEl && !captionEl.value) {
            const clipped = text.slice(0, CAPTION_MAX);
            captionEl.value = clipped;
            setCaption(clipped);
          }
        }
        if (files.length > 0) return addFiles(files);
        if (!title && !text) {
          toast.error("File dari galeri tidak ditemukan. Coba bagikan ulang.");
        }
      })
      .catch(() => toast.error("File dari galeri gagal dibaca."));
    // Hanya sekali saat halaman dibuka dari share target.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function fail(message: string) {
    setState("error");
    setNote(message);
    toast.error(message);
  }

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!drafts.ready) {
      fail(
        drafts.preparing
          ? "Tunggu sampai semua media selesai dipersiapkan."
          : drafts.items.length > 0
            ? "Hapus item yang gagal dipersiapkan dulu."
            : "Pilih minimal satu foto atau video.",
      );
      return;
    }

    if (musicFile.preparing) {
      fail("Tunggu sampai lagunya selesai dipersiapkan.");
      return;
    }

    const form = new FormData(event.currentTarget);
    // Snapshot tunggal mencegah file/dimensi/urutan berubah di tengah request.
    const items = drafts.items.flatMap((draft) =>
      draft.file && draft.dims ? [{ id: draft.id, file: draft.file, dims: draft.dims }] : [],
    );

    const song = music?.upload
      ? { id: music.track.id, file: music.upload.file, kind: "pin-music" as const }
      : null;

    setState("uploading");
    setNote("");
    let finalizing = false;
    try {
      // Lagu diunggah terakhir, jadi tiketnya berada setelah tiket media.
      const signed = await uploads.uploadAll(song ? [...items, song] : items);
      const songTicket = song ? signed[items.length].ticket : null;

      setState("saving");
      finalizing = true;
      const data = await postJson<{ approved?: boolean }>(
        "/api/media",
        {
          items: items.map((item, index) => ({
            ticket: signed[index].ticket,
            width: item.dims.width,
            height: item.dims.height,
          })),
          title: form.get("title")?.toString().trim() || null,
          category,
          caption: form.get("caption")?.toString().trim() || null,
          uploader_name: form.get("uploader_name")?.toString().trim() || null,
          allow_comments: allowComments,
          member_ids: memberIds,
          ...pinMusicPayload(music, songTicket),
        },
        "Gagal mengunggah",
      );
      uploads.forget();
      setState("sent");
      if (data.approved) {
        setNote("Berhasil diunggah dan langsung tampil.");
        toast.success("Pin langsung tampil");
      } else {
        setNote("Berhasil dikirim! Menunggu persetujuan admin sebelum tampil.");
        toast.success("Pin terkirim", {
          description: "Menunggu persetujuan admin sebelum tampil.",
        });
      }
      window.setTimeout(() => {
        drafts.reset();
        router.push("/");
      }, 1400);
    } catch (error) {
      // Server membersihkan seluruh tiket saat finalisasi ditolak permanen;
      // gangguan unggah/kuota tetap menyimpan file yang sudah terkirim.
      if (finalizing && !isRetryableApiError(error)) uploads.forget();
      uploads.clearProgress();
      fail(error instanceof Error ? error.message : "Gagal mengunggah");
    }
  }

  const submitLabel =
    state === "uploading"
      ? `Mengunggah ${uploads.overallProgress}%…`
      : state === "saving"
        ? "Menyimpan pin…"
        : state === "sent"
          ? "Terkirim"
          : drafts.items.length > 1
            ? `Bagikan ${drafts.items.length} item`
            : "Bagikan Pin";

  return (
    <>
      <form ref={formRef} onSubmit={onSubmit} className="space-y-6 pb-8">
        <MediaComposer
          drafts={drafts}
          activeIndex={activeIndex}
          onActiveIndexChange={setActiveIndex}
          onFiles={addFiles}
          onEdit={setEditingId}
          editButtonRef={editButtonRef}
          uploadProgress={uploads.itemProgress}
          disabled={busy || state === "sent"}
        />

        <section aria-label="Detail pin" className="space-y-2">
          <GroupLabel>Detail</GroupLabel>
          <MenuGroup className="scroll-mb-28">
            <GroupedField label="Judul" htmlFor="title">
              <input
                id="title"
                name="title"
                maxLength={MEDIA_METADATA_LIMITS.title}
                disabled={busy}
                onChange={(event) => setTitle(event.currentTarget.value)}
                placeholder="Beri judul yang menarik…"
                className={groupedInputClass}
              />
            </GroupedField>
            <GroupedField
              label="Caption"
              htmlFor="caption"
              trailing={
                <span
                  className={cn(
                    "text-caption2 tabular-nums",
                    captionLength > CAPTION_MAX - 30 ? "text-warning" : "text-muted",
                  )}
                >
                  {captionLength}/{CAPTION_MAX}
                </span>
              }
            >
              <textarea
                id="caption"
                name="caption"
                rows={3}
                maxLength={CAPTION_MAX}
                disabled={busy}
                onChange={(event) => setCaption(event.currentTarget.value)}
                placeholder="Ceritakan konteks media ini…"
                className={cn(groupedInputClass, "resize-none leading-relaxed")}
              />
            </GroupedField>
            {members.length > 0 && (
              <GroupedField label={`Tandai ${memberNoun}`} htmlFor="member-tags">
                <MemberTagPicker
                  id="member-tags"
                  members={members}
                  value={memberIds}
                  onChange={setMemberIds}
                  textValues={[title, caption]}
                  noun={memberNoun}
                  disabled={busy || state === "sent"}
                />
              </GroupedField>
            )}
            {(musicLibrary.tracks.length > 0 || musicLibrary.acceptsUploads) && (
              <GroupedField label="Musik (opsional)" htmlFor="pin-music">
                <PinMusicPicker
                  id="pin-music"
                  library={musicLibrary.tracks}
                  musicFile={musicLibrary.acceptsUploads ? musicFile : undefined}
                  value={music}
                  onChange={setMusic}
                  disabled={busy || state === "sent"}
                />
              </GroupedField>
            )}
            <GroupedField label="Unggah sebagai (opsional)" htmlFor="uploader_name">
              <input
                id="uploader_name"
                name="uploader_name"
                maxLength={MEDIA_METADATA_LIMITS.uploaderName}
                disabled={busy}
                placeholder="Nama kamu / Anonim"
                className={groupedInputClass}
              />
            </GroupedField>
          </MenuGroup>
        </section>

        <section aria-labelledby="category-label" className="scroll-mb-28 space-y-2">
          <GroupLabel id="category-label">Kategori</GroupLabel>
          <LiquidPillScrubber
            scrollable
            size="sm"
            role="radiogroup"
            ariaLabelledBy="category-label"
            value={category}
            onChange={setCategory}
            disabled={busy}
            options={MEDIA_CATEGORIES.map((item) => ({
              value: item,
              label: item,
            }))}
            className="-mx-4 px-4"
          />
        </section>

        <MenuGroup className="scroll-mb-32">
          <ToggleRow
            icon={<IconPlate icon={MessageCircle} size="sm" className="bg-tone-blue text-white" />}
            label="Izinkan komentar"
            description="Pengunjung dapat berkomentar setelah pin tampil."
            checked={allowComments}
            onChange={setAllowComments}
            disabled={busy}
          />
        </MenuGroup>

        {note && (
          <LiquidBanner
            tone={state === "error" ? "danger" : "success"}
            role={state === "error" ? "alert" : "status"}
            className="text-footnote font-medium"
          >
            {note}
          </LiquidBanner>
        )}

        <div className="sticky bottom-[calc(0.75rem+var(--safe-bottom))] z-20 mt-4">
          <CrystalGlass clarity="chrome" bezel={18} thickness={11} className="rounded-full p-1.5">
            <Button
              type="submit"
              size="lg"
              variant={!drafts.ready && !busy && state !== "sent" ? "glass" : "primary"}
              disabled={busy || state === "sent" || !drafts.ready}
              className={cn(
                "relative w-full overflow-hidden",
                // Progres dan status terkirim tetap pekat meski tombol terkunci.
                (busy || state === "sent") && "disabled:opacity-100",
                !drafts.ready && !busy && state !== "sent" && "border-0 bg-transparent text-muted shadow-none disabled:opacity-85",
                state === "sent" && "bg-success",
              )}
            >
              {busy && (
                <span
                  aria-hidden="true"
                  className={cn(styles.submitFill, "absolute inset-0 bg-white/20")}
                  style={{ transform: `scaleX(${state === "saving" ? 1 : uploads.overallProgress / 100})` }}
                />
              )}
              <span className="relative flex items-center gap-2" aria-live="polite">
                {state === "sent" && (
                  <CircleCheck className="animate-control-pop size-5" aria-hidden="true" />
                )}
                {submitLabel}
              </span>
            </Button>
          </CrystalGlass>
        </div>
      </form>

      <DraftPhotoEditor
        drafts={drafts}
        editingId={editingId}
        onClose={() => setEditingId(null)}
        returnFocus={getEditButton}
        appliedDescription="Foto asli masih bisa dipulihkan sebelum pin dibagikan."
      />
    </>
  );
}
