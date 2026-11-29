import { z } from "zod";
import { ok, parseBody, parseQuery, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { cleanLine, cleanText } from "@/lib/security/sanitize";
import { getProfile } from "@/lib/db/profile";
import {
  countVocabularyStats,
  createVocabularyItem,
  listCollections,
  listVocabulary,
} from "@/lib/db/vocabulary";
import { logActivity } from "@/lib/db/activity";

const QuerySchema = z.object({
  search: z.string().max(100).optional(),
  status: z.enum(["new", "learning", "review", "mastered"]).optional(),
  collectionId: z.string().optional(),
  dueOnly: z.enum(["true", "false"]).optional(),
});

const CreateVocabSchema = z.object({
  term: z.string().min(1).max(200),
  translation: z.string().max(300).default(""),
  definition: z.string().max(500).default(""),
  partOfSpeech: z.string().max(40).nullable().optional(),
  pronunciation: z.string().max(120).nullable().optional(),
  examples: z.array(z.string().max(300)).max(5).default([]),
  notes: z.string().max(500).nullable().optional(),
  language: z.string().min(2).max(12).optional(),
  source: z.enum(["lesson", "translation", "tutor", "custom"]).default("custom"),
  sourceRef: z.string().max(120).nullable().optional(),
  collectionId: z.string().nullable().optional(),
});

export const GET = route("vocabulary.list", async (req) => {
  const db = await getDb();
  const q = parseQuery(req, QuerySchema);
  const [items, collections, stats] = await Promise.all([
    listVocabulary(db, {
      search: q.search,
      status: q.status,
      collectionId: q.collectionId,
      dueOnly: q.dueOnly === "true",
    }),
    listCollections(db),
    countVocabularyStats(db),
  ]);
  return ok({ items, collections, stats });
});

export const POST = route("vocabulary.create", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, CreateVocabSchema);
  const profile = await getProfile(db);
  const language = body.language ?? profile.targetLanguage ?? "en";

  const { item, created } = await createVocabularyItem(db, {
    term: cleanLine(body.term, 200),
    translation: cleanLine(body.translation, 300),
    definition: cleanText(body.definition, 500),
    partOfSpeech: body.partOfSpeech ? cleanLine(body.partOfSpeech, 40) : null,
    pronunciation: body.pronunciation ? cleanLine(body.pronunciation, 120) : null,
    examples: body.examples.map((e) => cleanText(e, 300)).filter(Boolean),
    notes: body.notes ? cleanText(body.notes, 500) : null,
    language,
    source: body.source,
    sourceRef: body.sourceRef ?? null,
    collectionId: body.collectionId ?? null,
  });

  if (created) {
    await logActivity(db, { kind: "vocabulary", minutes: 0.5, refId: item.id, label: item.term });
  }
  return ok({ item, created }, { status: created ? 201 : 200 });
});
