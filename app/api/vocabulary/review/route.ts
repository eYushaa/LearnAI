import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getVocabularyItem, recordVocabularyReview } from "@/lib/db/vocabulary";
import { logActivity } from "@/lib/db/activity";
import { scheduleReview } from "@/lib/services/srs";
import type { ReviewGrade } from "@/lib/types";

const ReviewSchema = z.object({
  itemId: z.string().min(1),
  grade: z.number().int().min(0).max(3),
});

export const POST = route("vocabulary.review", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, ReviewSchema);
  const item = await getVocabularyItem(db, body.itemId);
  if (!item) throw new ApiError("NOT_FOUND", "Vocabulary item not found.");

  const grade = body.grade as ReviewGrade;
  const next = scheduleReview(item, grade);
  const updated = await recordVocabularyReview(db, item, next, grade);

  await logActivity(db, {
    kind: "review",
    minutes: 0.5,
    refId: updated.id,
    label: updated.term,
  });

  return ok({ item: updated });
});
