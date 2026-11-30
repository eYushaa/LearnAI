import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { cleanLine, cleanText } from "@/lib/security/sanitize";
import { getLearnerContext } from "@/lib/db/profile";
import { createConversation, createMessage, getConversation, listMessages } from "@/lib/db/tutor";
import { logActivity } from "@/lib/db/activity";
import { generateTutorTurn } from "@/lib/ai/tutor";
import { TUTOR_MODES } from "@/lib/types";

export const maxDuration = 60;

const ChatSchema = z.object({
  conversationId: z.string().optional(),
  mode: z.enum(TUTOR_MODES).default("free"),
  message: z.string().min(1).max(3000),
});

export const POST = route("tutor.chat", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, ChatSchema);
  const message = cleanText(body.message, 3000);
  if (!message) throw new ApiError("VALIDATION_ERROR", "Message cannot be empty.");

  await enforceRateLimit(db, "tutor");

  let conversation = body.conversationId ? await getConversation(db, body.conversationId) : null;
  if (body.conversationId && !conversation) {
    throw new ApiError("NOT_FOUND", "Conversation not found.");
  }
  if (!conversation) {
    conversation = await createConversation(db, {
      title: cleanLine(message, 60),
      mode: body.mode,
    });
  }

  const priorMessages = await listMessages(db, conversation.id, 12);
  const ctx = await getLearnerContext(db);

  const assistant = await generateTutorTurn(
    db,
    ctx,
    conversation.mode,
    priorMessages.map((m) => ({ role: m.role, content: m.content })),
    message,
  );

  const userMsg = await createMessage(db, {
    conversationId: conversation.id,
    role: "user",
    content: message,
  });

  const assistantMsg = await createMessage(db, {
    conversationId: conversation.id,
    role: "assistant",
    content: assistant.reply,
    meta: assistant.meta,
  });

  await logActivity(db, {
    kind: "tutor",
    minutes: 2,
    refId: conversation.id,
    label: conversation.title,
  });

  return ok({
    conversation,
    userMessage: userMsg,
    assistantMessage: assistantMsg,
  });
});
