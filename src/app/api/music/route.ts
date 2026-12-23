import { NextResponse } from "next/server";
import { readFailedResponse } from "@/lib/api/responses";
import { getPlaylist } from "@/lib/data";

/** GET /api/music — playlist terbaru untuk pemutar di halaman yang sudah lama terbuka. */
export async function GET() {
  try {
    return NextResponse.json({ tracks: await getPlaylist() });
  } catch (error) {
    return readFailedResponse("music", error, "Playlist belum bisa dimuat. Coba lagi sebentar.");
  }
}
