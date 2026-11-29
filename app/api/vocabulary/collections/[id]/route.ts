import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { deleteCollection } from "@/lib/db/vocabulary";

export const DELETE = route<{ params: Promise<{ id: string }> }>("vocabulary.collections.delete", async (_req, ctx) => {
  const { id } = await ctx.params;
  const db = await getDb();
  await deleteCollection(db, id);
  return ok({ deleted: true });
});
