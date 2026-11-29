import { z } from "zod";
import { ok, parseQuery, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { listActivity, utcDay } from "@/lib/db/activity";

const QuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(90).default(14),
  limit: z.coerce.number().int().min(1).max(200).default(30),
});

export const GET = route("analytics.activity", async (req) => {
  const db = await getDb();
  const q = parseQuery(req, QuerySchema);
  const since = new Date(Date.now() - (q.days - 1) * 86_400_000);
  const items = await listActivity(db, { sinceDay: utcDay(since), limit: q.limit });
  return ok({ items });
});
