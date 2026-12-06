import "server-only";
import type { Db } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";

/**
 * Per-user fixed-window rate limits for expensive operations.
 * Supabase: `check_rate_limit` RPC (works across serverless instances).
 * Demo store: in-memory counters.
 */
export const LIMITS = {
  curriculum: { max: 25, windowSec: 3600 },
  curriculumUpdate: { max: 25, windowSec: 3600 },
  lesson: { max: 40, windowSec: 3600 },
  lessonPrebuild: { max: 80, windowSec: 3600 },
  grading: { max: 60, windowSec: 3600 },
  translate: { max: 60, windowSec: 600 },
  tutor: { max: 40, windowSec: 600 },
  recommendations: { max: 10, windowSec: 3600 },
  vocabularyAssist: { max: 60, windowSec: 3600 },
} as const;

export type LimitName = keyof typeof LIMITS;

export async function enforceRateLimit(db: Db, name: LimitName): Promise<void> {
  const { max, windowSec } = LIMITS[name];
  let allowed = true;
  if (db.mode === "supabase") {
    const { data, error } = await db.sb.rpc("check_rate_limit", {
      p_bucket: name,
      p_max: max,
      p_window_seconds: windowSec,
    });
    // Fail open on limiter infrastructure errors, but log them.
    if (error) console.warn(`[rate-limit] rpc failed: ${error.code ?? ""}`);
    else allowed = data === true;
  } else {
    const windowStart = Math.floor(Date.now() / 1000 / windowSec) * windowSec;
    const key = `${db.userId}:${name}`;
    const rows = db.store.rateLimits;
    let row = rows.find((r) => r.key === key && r.windowStart === windowStart);
    if (!row) {
      // drop stale windows for this key
      db.store.rateLimits = rows.filter((r) => r.key !== key);
      row = { key, windowStart, count: 0 };
      db.store.rateLimits.push(row);
    }
    row.count++;
    allowed = row.count <= max;
  }
  if (!allowed) {
    throw new ApiError("RATE_LIMITED", "Too many requests from your account for this operation. Please wait a moment.");
  }
}
