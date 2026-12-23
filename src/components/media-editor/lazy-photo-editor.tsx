"use client";

import dynamic from "next/dynamic";
import { onDemand } from "@/components/ui/on-demand";
import type { PhotoEditorProps } from "./photo-editor";

const DynamicPhotoEditor = onDemand(() =>
  dynamic(() => import("./photo-editor").then((mod) => mod.PhotoEditor), { ssr: false }),
);

/**
 * Gerbang lazy-loading tunggal untuk PhotoEditor (pola sarang laba-laba):
 * seluruh pemakai (ImageField, RichEditor, MediaComposer) tidak memuat bundle
 * kanvas pengedit foto sebelum pengguna benar-benar membuka editor.
 */
export function PhotoEditor(props: PhotoEditorProps) {
  if (!props.open) return null;
  return <DynamicPhotoEditor {...props} onLoadFailed={props.onCancel} />;
}
