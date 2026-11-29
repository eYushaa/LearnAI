import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { deleteConversation } from "@/lib/db/tutor";

export const DELETE = route<{ params: Promise<{ id: string }> }>("tutor.conversations.delete", async (_req, ctx) => {
  const { id } = await ctx.params;
  const db = await getDb();
  await deleteConversation(db, id);
  return ok({ deleted: true });
});
