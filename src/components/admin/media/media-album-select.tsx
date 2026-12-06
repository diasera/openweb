"use client";

import { useState } from "react";
import { FolderOpen } from "lucide-react";
import { LiquidSelect } from "@/components/ui/liquid-select";
import { setMediaAlbum } from "@/app/profil/(admin)/media/album/actions";
import type { AlbumOption } from "@/lib/admin/albums";
import { useAdminAction } from "../use-admin-action";

/**
 * Pilih album satu media langsung dari kartu moderasi dengan menu `LiquidSelect`.
 * Nilai optimistis dikembalikan bila aksi gagal, dan mengikuti album tersimpan
 * setiap data server berubah (revalidasi sesudah simpan, perubahan admin lain).
 */
export function MediaAlbumSelect({
  mediaId,
  albumId,
  albums,
}: {
  mediaId: string;
  albumId: string | null;
  albums: AlbumOption[];
}) {
  const [value, setValue] = useState(albumId ?? "");
  const [syncedAlbumId, setSyncedAlbumId] = useState(albumId);
  // Sesuaikan state saat prop berubah (pola resmi React) alih-alih remount
  // lewat `key`, yang membuang fokus keyboard sesudah setiap simpan.
  if (albumId !== syncedAlbumId) {
    setSyncedAlbumId(albumId);
    setValue(albumId ?? "");
  }
  const { pending, run } = useAdminAction();

  if (albums.length === 0) return null;

  return (
    <LiquidSelect
      size="sm"
      ariaLabel="Album media"
      icon={<FolderOpen className="size-3.5" aria-hidden="true" />}
      value={value}
      disabled={pending}
      options={[
        { value: "", label: "Tanpa album" },
        ...albums.map((album) => ({ value: album.id, label: album.title })),
      ]}
      onChange={(next) => {
        const previous = value;
        setValue(next);
        run(() => setMediaAlbum(mediaId, next || null), {
          successMessage: next ? "Dimasukkan ke album" : "Dikeluarkan dari album",
          errorMessage: "Album media gagal diubah. Coba lagi.",
          onError: () => setValue(previous),
        });
      }}
      className="rounded-xl px-2.5"
    />
  );
}
