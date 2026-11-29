import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getAnalyticsOverview } from "@/lib/services/analytics";

export const GET = route("analytics.overview", async () => {
  const db = await getDb();
  const overview = await getAnalyticsOverview(db, 14);
  return ok({ overview });
});
