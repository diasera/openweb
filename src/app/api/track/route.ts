import { after, NextResponse } from "next/server";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { hasDatabase } from "@/lib/db";
import { runScheduledMaintenance } from "@/lib/security/maintenance";
import { ensureVisitorId, trackVisit } from "@/lib/visitors";

/** POST /api/track — catat kunjungan tanpa memengaruhi akses baca publik. */
export async function POST(request: Request) {
  const tracked = new NextResponse(null, { status: 204 });
  if (!hasDatabase()) return tracked;
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const visitorId = await ensureVisitorId(request.headers);
  if (!visitorId) return tracked;
  await trackVisit(visitorId, request.headers);
  after(runScheduledMaintenance);
  return tracked;
}
