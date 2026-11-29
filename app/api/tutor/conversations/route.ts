import { z } from "zod";
import { ApiError, ok, parseQuery, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getConversation, listConversations, listMessages } from "@/lib/db/tutor";

const QuerySchema = z.object({
  id: z.string().optional(),
});

export const GET = route("tutor.conversations.get", async (req) => {
  const db = await getDb();
  const q = parseQuery(req, QuerySchema);
  const conversations = await listConversations(db, 30);

  if (q.id) {
    const active = await getConversation(db, q.id);
    if (!active) throw new ApiError("NOT_FOUND", "Conversation not found.");
    const messages = await listMessages(db, active.id, 60);
    return ok({ conversations, active, messages });
  }

  return ok({ conversations, active: null, messages: [] });
});
