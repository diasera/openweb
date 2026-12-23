import { describe, expect, it } from "vitest";
import { inTransaction } from "../../scripts/database/transaction.mjs";

/** Sesi yang mencatat perintahnya; `broken` menirukan sambungan yang sudah putus. */
function recordingSession() {
  const commands: string[] = [];
  const state = { broken: false };
  return {
    commands,
    state,
    session: {
      query: async () => [],
      exec: async (sql: string) => {
        if (state.broken) throw new Error("sambungan sudah ditutup");
        commands.push(sql);
      },
    },
  };
}

describe("transaksi skrip database", () => {
  it("menyimpan bila berhasil, dan mengembalikan hasilnya", async () => {
    const { session, commands } = recordingSession();
    expect(await inTransaction(session, async () => "hasil")).toBe("hasil");
    expect(commands).toEqual(["begin", "commit"]);
  });

  it("uji coba dibatalkan walau berhasil", async () => {
    const { session, commands } = recordingSession();
    await inTransaction(session, async () => {}, { keep: false });
    expect(commands).toEqual(["begin", "rollback"]);
  });

  it("dibatalkan bila gagal", async () => {
    const { session, commands } = recordingSession();
    const work = async () => {
      throw new Error("gagal di tengah");
    };
    await expect(inTransaction(session, work)).rejects.toThrow("gagal di tengah");
    expect(commands).toEqual(["begin", "rollback"]);
  });

  it("melaporkan sebab aslinya walau sambungannya sudah putus", async () => {
    const { session, state } = recordingSession();
    const work = async () => {
      state.broken = true;
      throw new Error("jaringan terputus");
    };
    await expect(inTransaction(session, work)).rejects.toThrow("jaringan terputus");
  });
});
