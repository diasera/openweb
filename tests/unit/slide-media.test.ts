import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ResilientImage, SlideThumbnail } from "@/components/ui/slide-media";

const URL = "https://proyek.supabase.co/storage/v1/object/public/media/public/a.jpg";

describe("foto cadangan", () => {
  // next/image dengan `fill` diposisikan terhadap induknya, jadi tidak boleh ada
  // elemen tanpa posisi di antara foto dan wadah `relative` milik pemanggil.
  it("foto utama dirender tanpa elemen pembungkus", () => {
    const html = renderToStaticMarkup(
      createElement(ResilientImage, { src: URL, alt: "Foto", fill: true, sizes: "100vw" }),
    );
    expect(html).toMatch(/^<img /);
  });

  it("foto kecil dirender tanpa elemen pembungkus", () => {
    const slide = { id: "1", type: "photo", url: URL, mime_type: null, width: 4, height: 3 } as const;
    expect(renderToStaticMarkup(createElement(SlideThumbnail, { slide }))).toMatch(/^<img /);
  });
});
