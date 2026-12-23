import "server-only";
import { DATA_RETENTION_DAYS } from "@/lib/constants";
import { consumeRateLimit, RATE_LIMITS, type RateLimitPolicy } from "@/lib/security/rate-limit";
import { attempt } from "@/lib/store/job";
import { applyDataRetention } from "@/lib/store/maintenance";
import { sweepAbandonedUploads } from "@/lib/uploads/sweep";

/** Paling sering sekali per jendela kuotanya, dihitung untuk semua server sekaligus. */
async function runWhenDue(policy: RateLimitPolicy, work: () => Promise<void>): Promise<void> {
  const slot = await consumeRateLimit(policy, ["global"]);
  if (slot.ok && slot.allowed) await attempt(policy.scope, "", work);
}

/**
 * Satu pintu pemeliharaan terjadwal tanpa cron: dipicu di latar (`after()`)
 * oleh kunjungan dan unggahan, dengan kuota global agar tetap murah.
 */
export async function runScheduledMaintenance(): Promise<void> {
  await Promise.all([
    runWhenDue(RATE_LIMITS.uploadSweep, sweepAbandonedUploads),
    runWhenDue(RATE_LIMITS.dataRetention, () => applyDataRetention(DATA_RETENTION_DAYS)),
  ]);
}
