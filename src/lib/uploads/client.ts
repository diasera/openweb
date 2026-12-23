"use client";

import type { DetailedError } from "tus-js-client";
import { postJson } from "@/lib/api/client";
import { getSupabaseAnonKey, getSupabaseUrl } from "@/lib/supabase/env";
import { delay } from "@/lib/utils/concurrency";
import {
  descriptorFromFile,
  PUBLIC_UPLOAD_CACHE_CONTROL,
  validateUploadDescriptor,
} from "./policy";
import {
  signedResumableUploadEndpoint,
  UPLOAD_INTERRUPTED,
  type UploadProblem,
  uploadProblem,
} from "./storage";
import type { DirectUploadKind, DirectUploadProgress, SignedUpload } from "./types";

/** Supabase mewajibkan potongan TUS tepat 6 MB; berkas sampai sebesar itu dikirim sekali jalan. */
const CHUNK_BYTES = 6 * 1024 * 1024;
/** Jeda sebelum mencoba lagi; cukup untuk berpindah dari WiFi ke data seluler. */
const RETRY_DELAYS_MS = [0, 3_000, 5_000, 10_000, 20_000];
/** Tanpa kemajuan selama ini, sambungannya dianggap putus walau peramban belum melaporkannya. */
const STALL_MS = 60_000;
/** Izin berlaku 2 jam. Yang lebih tua dari ini diganti, supaya tidak habis di tengah jalan. */
const PERMIT_REUSE_MS = 60 * 60 * 1000;

interface Permit {
  signed: SignedUpload;
  issuedAt: number;
  /** Alamat unggahan bertahap yang sudah dimulai; potongan yang sampai tersimpan di sana. */
  resumeUrl: string | null;
}
type ReportSent = (bytes: number) => void;

interface FileUpload {
  kind: DirectUploadKind;
  /** Izin yang belum terpakai, supaya percobaan berikutnya melanjutkan yang terputus. */
  permit: Permit | null;
  running: Promise<SignedUpload> | null;
  onSent: ReportSent;
}
const uploads = new WeakMap<File, FileUpload>();

class UploadError extends Error {
  readonly canResume: boolean;
  constructor({ message, retry }: UploadProblem) {
    super(message);
    this.canResume = retry;
  }
}

async function requestPermit(kind: DirectUploadKind, file: File): Promise<Permit> {
  const descriptor = descriptorFromFile(kind, file);
  const policy = validateUploadDescriptor(descriptor);
  if (!policy.ok) throw new Error(policy.error);

  const signed = await postJson<Partial<SignedUpload>>(
    "/api/uploads/sign",
    descriptor,
    "Gagal menyiapkan unggahan.",
  );
  if (!signed.bucket || !signed.path || !signed.signedUrl || !signed.uploadToken || !signed.ticket) {
    throw new Error("Respons persiapan unggahan tidak lengkap.");
  }
  return { signed: signed as SignedUpload, issuedAt: Date.now(), resumeUrl: null };
}

/**
 * Sambungan yang mati diam-diam tidak pernah dilaporkan peramban, dan
 * unggahannya akan menunggu selamanya. Yang diam terlalu lama dibuat gagal,
 * supaya ikut dicoba lagi seperti sambungan yang putus.
 */
function failWhenStalled(request: XMLHttpRequest): void {
  let timer: ReturnType<typeof setTimeout>;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      request.abort();
      request.dispatchEvent(new Event("error"));
    }, STALL_MS);
  };
  request.addEventListener("loadstart", watch);
  request.upload.addEventListener("progress", watch);
  request.addEventListener("loadend", () => clearTimeout(timer));
}

/** Satu kali kirim. XMLHttpRequest, karena `fetch` tidak melaporkan kemajuan unggahan. */
function put(file: File, url: string, onSent: ReportSent) {
  return new Promise<UploadProblem | null>((resolve) => {
    const request = new XMLHttpRequest();
    const body = new FormData();
    body.append("cacheControl", PUBLIC_UPLOAD_CACHE_CONTROL);
    body.append("", file);
    failWhenStalled(request);
    request.upload.addEventListener("progress", ({ lengthComputable, loaded, total }) => {
      if (lengthComputable) onSent((loaded / total) * file.size);
    });
    request.addEventListener("error", () => resolve(uploadProblem(0, "")));
    request.addEventListener("load", () =>
      resolve(
        request.status >= 200 && request.status < 300
          ? null
          : uploadProblem(request.status, request.responseText),
      ),
    );
    const anonKey = getSupabaseAnonKey();
    request.open("PUT", url);
    request.setRequestHeader("apikey", anonKey);
    request.setRequestHeader("authorization", `Bearer ${anonKey}`);
    request.setRequestHeader("x-upsert", "false");
    request.send(body);
  });
}

/** Kirim berkas sekali jalan; bila terputus, diulang dari awal. */
async function sendWhole(file: File, { signed }: Permit, onSent: ReportSent): Promise<void> {
  let problem = await put(file, signed.signedUrl, onSent);
  for (const wait of RETRY_DELAYS_MS) {
    if (!problem?.retry) break;
    await delay(wait);
    problem = await put(file, signed.signedUrl, onSent);
  }
  if (problem) throw new UploadError(problem);
}

/** Kirim berkas besar per potongan; bila terputus, dilanjutkan dari potongan terakhir. */
async function sendInChunks(file: File, permit: Permit, onSent: ReportSent): Promise<void> {
  const { Upload } = await import("tus-js-client").catch(() => {
    throw new UploadError({ message: UPLOAD_INTERRUPTED, retry: true });
  });
  const { signed } = permit;
  const problemOf = (error: Error | DetailedError) => {
    const response = "originalResponse" in error ? error.originalResponse : null;
    return uploadProblem(response?.getStatus() ?? 0, response?.getBody() ?? "");
  };

  await new Promise<void>((resolve, reject) => {
    const upload = new Upload(file, {
      endpoint: signedResumableUploadEndpoint(getSupabaseUrl()),
      uploadUrl: permit.resumeUrl,
      chunkSize: CHUNK_BYTES,
      retryDelays: RETRY_DELAYS_MS,
      uploadDataDuringCreation: true,
      storeFingerprintForResuming: false,
      // Izin unggah ada di token `x-signature`; jalur `/sign` tidak membaca JWT.
      headers: { apikey: getSupabaseAnonKey(), "x-signature": signed.uploadToken },
      metadata: {
        bucketName: signed.bucket,
        objectName: signed.path,
        contentType: file.type,
        cacheControl: PUBLIC_UPLOAD_CACHE_CONTROL,
      },
      onBeforeRequest: (request) => failWhenStalled(request.getUnderlyingObject()),
      onUploadUrlAvailable: () => {
        permit.resumeUrl = upload.url;
      },
      // Bawaan pustakanya langsung menyerah saat perangkat sekejap offline,
      // padahal justru itu yang terjadi ketika HP berpindah jaringan.
      onShouldRetry: (error) => problemOf(error)?.retry ?? false,
      onProgress: onSent,
      onError: (error) => {
        const problem = problemOf(error);
        if (problem) reject(new UploadError(problem));
        else resolve();
      },
      onSuccess: () => resolve(),
    });
    upload.start();
  });
}

async function send(file: File, upload: FileUpload): Promise<SignedUpload> {
  const onSent: ReportSent = (bytes) => upload.onSent(bytes);
  if (!upload.permit || Date.now() - upload.permit.issuedAt > PERMIT_REUSE_MS) {
    upload.permit = await requestPermit(upload.kind, file);
  }
  const { permit } = upload;
  onSent(0);
  try {
    await (file.size > CHUNK_BYTES ? sendInChunks : sendWhole)(file, permit, onSent);
  } catch (error) {
    if (!(error instanceof UploadError && error.canResume)) upload.permit = null;
    throw error;
  }
  upload.permit = null;
  onSent(file.size);
  return permit.signed;
}

/**
 * Unggah satu berkas langsung ke penyimpanan, tanpa melewati server situs.
 *
 * Panggilan berikutnya untuk berkas yang sama melanjutkan unggahan yang
 * terputus, atau ikut menunggu bila masih berjalan.
 */
export function uploadFile(
  kind: DirectUploadKind,
  file: File,
  onProgress?: (progress: DirectUploadProgress) => void,
): Promise<SignedUpload> {
  const onSent: ReportSent = (sent) =>
    onProgress?.({ sent, total: file.size, percentage: Math.round((sent / file.size) * 100) });

  let upload = uploads.get(file);
  if (upload?.kind !== kind) {
    upload = { kind, permit: null, running: null, onSent };
    uploads.set(file, upload);
  }
  const current = upload;
  current.onSent = onSent;
  current.running ??= send(file, current).finally(() => {
    current.running = null;
  });
  return current.running;
}
