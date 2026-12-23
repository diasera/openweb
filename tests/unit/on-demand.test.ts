import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { loadOnDemand, loadUntilReady } from "@/lib/utils/on-demand";

const failed = () =>
  Promise.reject(new Error("Failed to load chunk /_next/static/chunks/1a2b.js from module 77133"));

describe("kode yang baru diunduh saat dipakai", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("kegagalannya dijelaskan untuk pengguna, sebabnya tetap tercatat", async () => {
    expect(await loadOnDemand(async () => "modul")).toBe("modul");
    const error = await loadOnDemand(failed).catch((reason: Error) => reason);
    expect(error).toMatchObject({
      message: "Belum bisa dimuat. Periksa koneksi lalu coba lagi.",
      cause: { message: expect.stringContaining("chunk") },
    });
  });

  it("yang wajib ada dicoba lagi sampai berhasil, makin lama makin jarang", async () => {
    const attempts: number[] = [];
    const start = Date.now();
    const loaded = loadUntilReady(() => {
      attempts.push(Date.now() - start);
      return attempts.length < 8 ? failed() : Promise.resolve("animasi");
    });
    await vi.runAllTimersAsync();
    expect(await loaded).toBe("animasi");
    expect(attempts).toEqual([0, 1_000, 3_000, 7_000, 15_000, 31_000, 61_000, 91_000]);
  });
});
