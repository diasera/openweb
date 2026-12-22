import type { ManagedImageKind } from "@/lib/assets/managed-image-specs";

/** `music` = pustaka lewat menu Musik; `pin-music` = lagu kiriman di Buat Pin. */
export type DirectUploadKind = "media" | "music" | "pin-music" | ManagedImageKind;

export interface UploadDescriptor {
  kind: DirectUploadKind;
  name: string;
  type: string;
  size: number;
}

export interface SignedUpload {
  bucket: string;
  path: string;
  signedUrl: string;
  uploadToken: string;
  ticket: string;
}

export interface DirectUploadProgress {
  sent: number;
  total: number;
  percentage: number;
}
