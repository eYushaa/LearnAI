import { z } from "zod";
import { ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { cleanLine, cleanText } from "@/lib/security/sanitize";
import { deleteVocabularyItem, updateVocabularyItem } from "@/lib/db/vocabulary";

const PatchVocabSchema = z.object({
  term: z.string().min(1).max(200).optional(),
  translation: z.string().max(300).optional(),
  definition: z.string().max(500).optional(),
  partOfSpeech: z.string().max(40).nullable().optional(),
  pronunciation: z.string().max(120).nullable().optional(),
  examples: z.array(z.string().max(300)).max(5).optional(),
  notes: z.string().max(500).nullable().optional(),
  collectionId: z.string().nullable().optional(),
});

export const PATCH = route<{ params: Promise<{ id: string }> }>("vocabulary.patch", async (req, ctx) => {
  const { id } = await ctx.params;
  const db = await getDb();
  const body = await parseBody(req, PatchVocabSchema);
  const item = await updateVocabularyItem(db, id, {
    term: body.term !== undefined ? cleanLine(body.term, 200) : undefined,
    translation: body.translation !== undefined ? cleanLine(body.translation, 300) : undefined,
    definition: body.definition !== undefined ? cleanText(body.definition, 500) : undefined,
    partOfSpeech: body.partOfSpeech !== undefined ? (body.partOfSpeech ? cleanLine(body.partOfSpeech, 40) : null) : undefined,
    pronunciation: body.pronunciation !== undefined ? (body.pronunciation ? cleanLine(body.pronunciation, 120) : null) : undefined,
    examples: body.examples !== undefined ? body.examples.map((e) => cleanText(e, 300)).filter(Boolean) : undefined,
    notes: body.notes !== undefined ? (body.notes ? cleanText(body.notes, 500) : null) : undefined,
    collectionId: body.collectionId,
  });
  return ok({ item });
});

export const DELETE = route<{ params: Promise<{ id: string }> }>("vocabulary.delete", async (_req, ctx) => {
  const { id } = await ctx.params;
  const db = await getDb();
  await deleteVocabularyItem(db, id);
  return ok({ deleted: true });
});
