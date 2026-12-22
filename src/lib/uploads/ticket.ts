import "server-only";
import { SignJWT, jwtVerify } from "jose";
import { isManagedImageKind } from "@/lib/assets/managed-image-specs";
import { getAuthSecretKey } from "@/lib/auth/session";
import type { DirectUploadKind } from "./types";

const ISSUER = "webkelas-upload";
const AUDIENCE = "upload-finalize";
/** Tiket dan signed upload URL Supabase sama-sama berlaku 2 jam. */
export const UPLOAD_TICKET_TTL_SECONDS = 2 * 60 * 60;

export interface UploadTicketPayload {
  kind: DirectUploadKind;
  bucket: string;
  path: string;
  mime: string;
  size: number;
  source: "public" | "admin";
  adminId?: string;
}

export async function signUploadTicket(
  payload: UploadTicketPayload,
): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setIssuedAt()
    .setExpirationTime(`${UPLOAD_TICKET_TTL_SECONDS}s`)
    .sign(getAuthSecretKey());
}

export async function verifyUploadTicket(
  token: string,
): Promise<UploadTicketPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getAuthSecretKey(), {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
    });
    const validKind =
      payload.kind === "media" ||
      payload.kind === "music" ||
      payload.kind === "pin-music" ||
      isManagedImageKind(payload.kind);
    if (
      !validKind ||
      typeof payload.bucket !== "string" ||
      typeof payload.path !== "string" ||
      typeof payload.mime !== "string" ||
      typeof payload.size !== "number" ||
      (payload.source !== "public" && payload.source !== "admin")
    ) {
      return null;
    }
    return {
      kind: payload.kind as DirectUploadKind,
      bucket: payload.bucket,
      path: payload.path,
      mime: payload.mime,
      size: payload.size,
      source: payload.source,
      ...(typeof payload.adminId === "string"
        ? { adminId: payload.adminId }
        : {}),
    };
  } catch {
    return null;
  }
}
