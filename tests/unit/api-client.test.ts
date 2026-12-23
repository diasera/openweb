import { afterEach, describe, expect, it, vi } from "vitest";
import { ApiError, isRetryableApiError, postJson, requestJson } from "@/lib/api/client";

const answer = (work: () => Promise<Response>) => vi.stubGlobal("fetch", work);
const failure = (request: Promise<unknown>) => request.then(() => null, (error: unknown) => error);

describe("permintaan dari peramban ke server situs", () => {
  afterEach(() => void vi.unstubAllGlobals());

  it("yang tidak terjawab dijelaskan dalam bahasa situs dan layak diulang", async () => {
    answer(async () => {
      throw new TypeError("Failed to fetch");
    });
    const error = await failure(postJson("/api/media", {}, "Gagal mengunggah"));
    expect(error).toEqual(new ApiError("Tidak dapat terhubung. Periksa koneksi lalu coba lagi.", 0));
    expect(isRetryableApiError(error)).toBe(true);
  });

  it("yang dibatalkan sendiri bukan gangguan koneksi", async () => {
    const aborted = new DOMException("dibatalkan", "AbortError");
    answer(async () => {
      throw aborted;
    });
    expect(await failure(requestJson("/api/search", {}, "Gagal"))).toBe(aborted);
    expect(isRetryableApiError(aborted)).toBe(false);
  });

  it("penolakan membawa pesan server; hanya kuota dan gangguan yang layak diulang", async () => {
    const outcomes = [];
    for (const status of [400, 409, 429, 500, 503]) {
      answer(async () => Response.json({ error: `galat ${status}` }, { status }));
      const error = (await failure(requestJson("/api/x", {}, "Gagal"))) as ApiError;
      outcomes.push([error.message, isRetryableApiError(error)]);
    }
    expect(outcomes).toEqual([
      ["galat 400", false],
      ["galat 409", false],
      ["galat 429", true],
      ["galat 500", true],
      ["galat 503", true],
    ]);
  });
});
