"use client";

import { useState, type ReactNode } from "react";
import {
  Download,
  IdCard,
  LoaderCircle,
  RotateCcw,
  RotateCw,
  ZoomIn,
} from "lucide-react";
import { LazyMemberPass3D } from "@/components/3d/lazy-3d";
import { useGraphics } from "@/components/3d/graphics-provider";
import { IconButton } from "@/components/ui/icon-button";
import { Avatar } from "@/components/ui/avatar";
import { buttonClass } from "@/components/ui/button";
import { CopyButton } from "@/components/ui/copy-button";
import { LazyMediaLightbox } from "@/components/ui/lazy-media-lightbox";
import { Modal } from "@/components/ui/modal";
import { QrCodeSvg } from "@/components/ui/qr-code";
import { useToast } from "@/components/ui/toast";
import { StoryShareButton } from "@/components/public/story-share-button";
import { memberProfilePath } from "@/lib/members/slug";
import type { MemberRow } from "@/lib/types/database";
import { cn } from "@/lib/utils/cn";
import { loadOnDemand } from "@/lib/utils/on-demand";
import { formatSiteDate } from "@/lib/utils/time";

export interface MemberPassData {
  member: MemberRow;
  siteName: string;
  roleLabel: string | null;
  identifierLabel?: string;
  profileUrl?: string;
  mediaCount?: number;
  blogCount?: number;
}

function resolveProfileUrl(member: MemberRow, explicitUrl?: string): string {
  if (explicitUrl) return explicitUrl;
  const path = memberProfilePath(member);
  if (typeof window !== "undefined") {
    return `${window.location.origin}${path}`;
  }
  return path;
}

function formatHostPath(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/**
 * Modal Kartu Anggota Digital Fisik 3D (Pillar 2):
 * Lempeng akrilik ber-bevel 3D yang bisa diputar bebas 360° dengan inersia
 * (identitas + foto profil di depan, QR Code offline tajam di belakang),
 * lengkap dengan fallback 2D/QR aksesibel bila WebGL tidak aktif, salin
 * tautan, dan ekspor Kartu Story 9:16 PNG.
 */
export function MemberPassModal({
  open,
  onClose,
  data,
}: {
  open: boolean;
  onClose: () => void;
  data: MemberPassData;
}) {
  const [flipped, setFlipped] = useState(false);
  const { enabled } = useGraphics();
  const [resetNonce, setResetNonce] = useState(0);
  const [downloadingPng, setDownloadingPng] = useState(false);
  const { toast } = useToast();
  const { member, siteName, roleLabel, mediaCount, blogCount } = data;
  const profileUrl = resolveProfileUrl(member, data.profileUrl);
  const hostPath = formatHostPath(profileUrl);
  const joinedLabel = member.created_at
    ? `Bergabung ${formatSiteDate(member.created_at, "monthYear")}`
    : null;

  const memberStorySpec = {
    kind: "member" as const,
    siteName,
    name: member.name,
    role: roleLabel,
    identifier: member.nim,
    bio: member.bio,
    joinedLabel,
    photoUrl: member.photo_url,
    qrUrl: profileUrl,
    filename: `kartu-${member.slug ?? member.id.slice(0, 8)}`,
  };

  async function handleDownloadPng() {
    if (downloadingPng) return;
    setDownloadingPng(true);
    try {
      const { downloadStoryCardPng } = await loadOnDemand(() => import("@/lib/story-card"));
      await downloadStoryCardPng(memberStorySpec);
      toast.success("Kartu ID Digital PNG diunduh");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Gagal mengunduh Kartu ID PNG.",
      );
    } finally {
      setDownloadingPng(false);
    }
  }

  function handleClose() {
    setFlipped(false);
    setResetNonce(0);
    onClose();
  }

  const staticFallback = (
    <div className="glass-card-flat flex h-full w-full flex-col items-center justify-between rounded-[1.75rem] p-5 text-center">
      <p className="text-muted text-[0.68rem] font-bold tracking-[0.18em] uppercase">
        {siteName}
      </p>
      {flipped ? (
        <div className="flex flex-col items-center gap-2.5">
          <div className="border-border rounded-2xl border bg-white p-2 shadow-sm">
            <QrCodeSvg
              value={profileUrl}
              label={`Kode QR profil ${member.name}`}
              size={156}
              className="p-0"
            />
          </div>
          <p className="text-muted max-w-[16rem] truncate font-mono text-[0.68rem]">
            {hostPath}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-center">
          <Avatar
            name={member.name}
            src={member.photo_url}
            size={84}
            ring={member.is_pengurus}
          />
          <h3 className="font-display mt-3 text-lg font-bold">{member.name}</h3>
          {roleLabel && (
            <p className="text-muted mt-0.5 text-xs font-medium">{roleLabel}</p>
          )}
        </div>
      )}
      <p className="text-muted text-[0.7rem]">
        {joinedLabel ?? "Anggota Aktif"}
      </p>
    </div>
  );

  return (
    <Modal open={open} onClose={handleClose} title="Kartu ID Digital 3D">
      <div className="space-y-3.5">
        {/* Panggung Kartu Fisik 3D 360° */}
        <div className="glass-well relative mx-auto h-[23.5rem] w-full max-w-[21.5rem] overflow-hidden rounded-[2rem]">
          {open && (
            <LazyMemberPass3D
              siteName={siteName}
              name={member.name}
              roleLabel={roleLabel}
              nim={member.nim}
              bio={member.bio}
              photoUrl={member.photo_url}
              isCore={Boolean(member.is_pengurus)}
              joinedLabel={joinedLabel}
              mediaCount={mediaCount}
              blogCount={blogCount}
              profileUrl={profileUrl}
              hostPath={hostPath}
              flipped={flipped}
              resetNonce={resetNonce}
              onSideChange={setFlipped}
              fallback={staticFallback}
              className="h-full w-full"
            />
          )}

          {enabled && (
            <div className="pointer-events-none absolute inset-x-3 top-3 flex items-center justify-between gap-2">
              <span className="glass-pill-subtle rounded-full px-2.5 py-0.5 text-[0.68rem] font-semibold">
                {flipped ? "Sisi QR · 360°" : "Identitas · 360°"}
              </span>
              <IconButton
                onClick={() => setResetNonce((n) => n + 1)}
                aria-label="Reset sudut kartu 3D"
                title="Reset sudut"
                className="pointer-events-auto"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
              </IconButton>
            </div>
          )}
        </div>

        <p className="text-foreground/80 text-center text-caption1 font-medium">
          {enabled
            ? "Seret kartu untuk memutar 360°, atau gunakan tombol di bawah untuk membalik kartu."
            : "Gunakan tombol di bawah untuk beralih antara identitas dan kode QR."}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setFlipped((prev) => !prev)}
            className={buttonClass({ variant: "outline", size: "sm" })}
          >
            <RotateCw className="size-3.5" aria-hidden="true" />
            {flipped ? "Lihat Depan" : "Tampilkan QR"}
          </button>

          <CopyButton
            value={profileUrl}
            label="Salin Tautan"
            successMessage="Tautan profil disalin"
            showLabel
            className="h-9 rounded-full px-3.5 text-xs"
          />

          <StoryShareButton
            variant="outlineSm"
            label="Kartu Story"
            spec={memberStorySpec}
          />

          <button
            type="button"
            disabled={downloadingPng}
            onClick={() => void handleDownloadPng()}
            className={buttonClass({ variant: "outline", size: "sm" })}
          >
            {downloadingPng ? (
              <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Download className="size-3.5" aria-hidden="true" />
            )}
            Unduh PNG
          </button>
        </div>
      </div>
    </Modal>
  );
}

/** Tombol pemicu Kartu ID Digital yang dipakai di MemberHero & Buku Angkatan. */
export function MemberPassButton({
  data,
  variant = "pill",
  className,
}: {
  data: MemberPassData;
  variant?: "pill" | "subtle";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          variant === "pill"
            ? buttonClass({ variant: "outline", size: "sm" })
            : "glass-pill-subtle motion-pressable text-muted hover:text-foreground inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-caption2 font-semibold transition-colors",
          className,
        )}
      >
        <IdCard
          className={variant === "pill" ? "size-4" : "size-3.5"}
          aria-hidden="true"
        />
        <span>Kartu ID</span>
      </button>

      <MemberPassModal open={open} onClose={() => setOpen(false)} data={data} />
    </>
  );
}

/** Pembungkus avatar profil agar bisa diketuk untuk melihat foto layar penuh. */
export function MemberAvatarZoom({
  name,
  photoUrl,
  children,
}: {
  name: string;
  photoUrl: string | null;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  if (!photoUrl) return <>{children}</>;

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Perbesar foto profil ${name}`}
        className="group relative cursor-zoom-in rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        {children}
        <span
          aria-hidden="true"
          className="glass-button text-foreground absolute bottom-1 right-1 grid size-7 place-items-center rounded-full opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        >
          <ZoomIn className="size-3.5" />
        </span>
      </button>

      <LazyMediaLightbox
        open={open}
        onClose={() => setOpen(false)}
        label={`Foto profil ${name}`}
        slides={[
          {
            id: `avatar-${name}`,
            type: "photo",
            url: photoUrl,
            mime_type: null,
            width: null,
            height: null,
          },
        ]}
      />
    </>
  );
}
