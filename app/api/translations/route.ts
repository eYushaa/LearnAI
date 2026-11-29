import { z } from "zod";
import { ok, parseQuery, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { listTranslations } from "@/lib/db/translations";

const QuerySchema = z.object({
  favorites: z.enum(["true", "false"]).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const GET = route("translations.list", async (req) => {
  const db = await getDb();
  const q = parseQuery(req, QuerySchema);
  const items = await listTranslations(db, {
    favoritesOnly: q.favorites === "true",
    limit: q.limit ?? 40,
  });
  return ok({ items });
});
