import "server-only";
import type { z } from "zod";
import { validationErrorMessage } from "@/lib/action-result";
import { hasDatabase } from "@/lib/db";
import { checkPublicAccess, type RateLimitPolicy } from "@/lib/security/rate-limit";
import { readJsonBody, validateMutationOrigin } from "./request";
import { databaseUnavailableResponse, failureResponse, rateLimitResponse } from "./responses";

/** Pemeriksaan awal bersama untuk seluruh endpoint mutasi berbasis database. */
export function mutationPrerequisiteResponse(request: Request) {
  if (!hasDatabase()) return databaseUnavailableResponse();

  const originError = validateMutationOrigin(request);
  return originError ? failureResponse({ error: originError, status: 403 }) : null;
}

/**
 * Gerbang interaksi publik setelah pemeriksaan request awal dilakukan. Dipisah
 * agar endpoint campuran admin/publik tidak memberi rate limit publik ke admin.
 * `retryable` membedakan kuota/gangguan sementara dari penolakan final (blokir).
 */
export async function guardPublicInteraction(
  request: Request,
  policy: RateLimitPolicy,
  blockedMessage: string,
) {
  const { limit, blocked } = await checkPublicAccess(policy, request.headers);
  if (!limit.ok || !limit.allowed) {
    return { ok: false as const, retryable: true, response: rateLimitResponse(limit) };
  }
  if (blocked) {
    const response = failureResponse({ error: blockedMessage, status: 403 });
    return { ok: false as const, retryable: false, response };
  }
  return { ok: true as const };
}

interface PublicMutationRules<Schema extends z.ZodType> {
  policy: RateLimitPolicy;
  /** Pesan untuk IP yang diblokir admin. */
  blocked: string;
  schema: Schema;
  /** Pengganti pesan validasi bawaan skema. */
  invalid?: string;
  maxBytes?: number;
}

/** Satu pintu aksi publik: asal permintaan, kuota, blokir IP, lalu isinya. */
export async function readPublicMutation<Schema extends z.ZodType>(
  request: Request,
  { policy, blocked, schema, invalid, maxBytes = 1024 }: PublicMutationRules<Schema>,
) {
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return { ok: false as const, response: prerequisite };
  const guarded = await guardPublicInteraction(request, policy, blocked);
  if (!guarded.ok) return { ok: false as const, response: guarded.response };

  const body = await readJsonBody(request, maxBytes);
  if (!body.ok) return { ok: false as const, response: failureResponse(body) };
  const parsed = schema.safeParse(body.data);
  if (parsed.success) return { ok: true as const, data: parsed.data };
  const error = invalid ?? validationErrorMessage(parsed);
  return { ok: false as const, response: failureResponse({ error, status: 400 }) };
}
