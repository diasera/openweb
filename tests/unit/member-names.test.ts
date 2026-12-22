import { describe, expect, it } from "vitest";
import { shortName, summarizeNames } from "@/lib/members/names";

describe("Nama panggilan anggota", () => {
  it("memakai kata pertama", () => {
    expect(shortName("Nadia Putri")).toBe("Nadia");
    expect(shortName("  Raka  ")).toBe("Raka");
  });

  it("tidak berhenti di singkatan", () => {
    expect(shortName("M. Rizky Akbar")).toBe("M. Rizky");
    expect(shortName("Muh. Fikri")).toBe("Muh. Fikri");
    expect(shortName("A Bima Saputra")).toBe("A Bima");
  });
});

describe("Ringkasan anggota yang ditandai", () => {
  it("menyebut semuanya bila hanya satu atau dua", () => {
    expect(summarizeNames(["Bima Saputra"])).toBe("Bima");
    expect(summarizeNames(["Raka Pratama", "Dewi Lestari"])).toBe("Raka dan Dewi");
  });

  it("menghitung sisanya bila lebih", () => {
    expect(summarizeNames(["Nadia", "Raka", "Salsa"])).toBe("Nadia, Raka, dan 1 lainnya");
    expect(summarizeNames(["Nadia", "Raka", "Salsa", "Bima", "Aulia", "Fikri"])).toBe(
      "Nadia, Raka, dan 4 lainnya",
    );
  });
});
