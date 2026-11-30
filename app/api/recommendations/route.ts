import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getLearnerContext } from "@/lib/db/profile";
import { listRecommendations } from "@/lib/db/recommendations";
import { refreshRecommendations } from "@/lib/ai/recommendations";

export const maxDuration = 60;

export const GET = route("recommendations.get", async () => {
  const db = await getDb();
  const existing = await listRecommendations(db);
  if (existing.length > 0) return ok({ items: existing });
  const ctx = await getLearnerContext(db);
  const items = await refreshRecommendations(db, ctx);
  return ok({ items });
});

export const POST = route("recommendations.refresh", async () => {
  const db = await getDb();
  await enforceRateLimit(db, "recommendations");
  const ctx = await getLearnerContext(db);
  const items = await refreshRecommendations(db, ctx);
  return ok({ items });
});
