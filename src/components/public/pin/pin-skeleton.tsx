"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { PhotoLight } from "@/components/ui/photo-light";
import { Skeleton, SkeletonPills, SkeletonText } from "@/components/ui/skeleton";
import { SlideMedia } from "@/components/ui/slide-media";
import { pinPhotoSizes, slideAspectRatio } from "@/lib/media/display";
import { leavePinEntry, readPinEntry } from "@/lib/media/pin-entry";
import { cn } from "@/lib/utils/cn";
import { PhotoFrame, photoSize } from "./pin-photo";
import styles from "./pin.module.css";

/** Bentuk foto yang paling sering dibuka; dipakai bila fotonya belum diketahui. */
const UNKNOWN_SIZE = { ratio: 4 / 3, stage: 4 / 3 };

/**
 * Kerangka halaman Pin. Saat datang dari geseran, fotonya sudah terlihat dan
 * tetap di tempat; hanya detailnya yang berupa kerangka.
 */
export function PinSkeleton() {
  const pinId = usePathname().split("/")[2] ?? "";
  const [entry] = useState(() => readPinEntry(pinId));
  const preview = entry?.pin.preview;
  const size = entry
    ? { ratio: slideAspectRatio(entry.pin.preview), stage: entry.pin.stage }
    : UNKNOWN_SIZE;

  // Panggung sudah setinggi tujuannya di sini, jadi halaman aslinya tidak bergerak lagi.
  useEffect(() => {
    if (entry) leavePinEntry({ ...entry, stageHeight: undefined });
  }, [entry]);

  return (
    <div className={styles.page}>
      <div className={cn(styles.room, styles.sized)} style={photoSize(size)}>
        <div className={styles.backdrop}>
          {preview && (
            <PhotoLight
              layers={[{ slide: preview, near: true, style: photoSize(size) }]}
              shown={preview.id}
              layerClassName={styles.sized}
            />
          )}
        </div>
        <div className={styles.layout}>
          <div className={styles.media}>
            <div className={styles.stage}>
              <PhotoFrame>
                {preview ? (
                  <SlideMedia slide={preview} alt="" sizes={pinPhotoSizes(size.ratio)} near instant videoMuted />
                ) : (
                  <Skeleton className="absolute inset-0 rounded-[inherit]" />
                )}
              </PhotoFrame>
            </div>
            <div className={styles.rail} />
          </div>
          <div className={styles.sheet}>
            <div className={styles.content}>
              <div className={cn(styles.card, "space-y-5")}>
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-4 w-32 rounded-md" />
                    <Skeleton className="h-3 w-20 rounded-md" />
                  </div>
                </div>
                <SkeletonText lines={2} lineClassName="h-6" />
                <SkeletonPills count={4} />
                <Skeleton className="h-11 w-full rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
