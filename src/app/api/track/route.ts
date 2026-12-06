import { after, NextResponse } from "next/server";
import { headers } from "next/headers";
import { isSupabaseConfigured } from "@/lib/supabase/public";
import { getClientIp, getUserAgent, parseDevice } from "@/lib/utils/request";
import { getVisitorId, recordVisit } from "@/lib/visitors";
import { mutationPrerequisiteResponse } from "@/lib/api/public-mutation";
import { runScheduledMaintenance } from "@/lib/security/maintenance";

/** POST /api/track — catat kunjungan tanpa memengaruhi akses baca publik. */
export async function POST(request: Request) {
  if (!isSupabaseConfigured()) return new NextResponse(null, { status: 204 });
  const prerequisite = mutationPrerequisiteResponse(request);
  if (prerequisite) return prerequisite;

  const hdrs = await headers();
  const ip = getClientIp(hdrs);
  const userAgent = getUserAgent(hdrs);

  const vid = await getVisitorId(true, hdrs);
  if (!vid) return new NextResponse(null, { status: 204 });
  await recordVisit(vid, ip, userAgent, parseDevice(userAgent, hdrs));
  after(runScheduledMaintenance);
  return new NextResponse(null, { status: 204 });
}
