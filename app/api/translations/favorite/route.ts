import { z } from "zod";
import { ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { toggleFavoriteTranslation } from "@/lib/db/translations";

const FavSchema = z.object({
  id: z.string().min(1),
  favorite: z.boolean().optional(),
});

export const POST = route("translations.favorite", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, FavSchema);
  const item = await toggleFavoriteTranslation(db, body.id, body.favorite);
  return ok({ item });
});
