import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { ApiError, DbError } from "@/lib/api/http";
import type {
  ReviewGrade,
  VocabSource,
  VocabStatus,
  VocabularyCollection,
  VocabularyItem,
} from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapCollection(r: any): VocabularyCollection {
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    createdAt: r.created_at,
  };
}

function mapItem(r: any): VocabularyItem {
  return {
    id: r.id,
    userId: r.user_id,
    term: r.term,
    translation: r.translation ?? "",
    definition: r.definition ?? "",
    partOfSpeech: r.part_of_speech ?? null,
    pronunciation: r.pronunciation ?? null,
    examples: r.examples ?? [],
    notes: r.notes ?? null,
    language: r.language,
    source: r.source,
    sourceRef: r.source_ref ?? null,
    collectionId: r.collection_id ?? null,
    status: r.status,
    easeFactor: Number(r.ease_factor ?? 2.5),
    intervalDays: Number(r.interval_days ?? 0),
    repetitions: r.repetitions ?? 0,
    lapses: r.lapses ?? 0,
    dueAt: r.due_at,
    lastReviewedAt: r.last_reviewed_at ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export async function listCollections(db: Db): Promise<VocabularyCollection[]> {
  if (db.mode === "memory") {
    return db.store.collections.filter((c) => c.userId === db.userId).sort((a, b) => a.name.localeCompare(b.name));
  }
  const { data, error } = await db.sb
    .from("vocabulary_collections")
    .select("*")
    .eq("user_id", db.userId)
    .order("name");
  if (error) throw new DbError("vocab.collections.list", error);
  return (data ?? []).map(mapCollection);
}

export async function createCollection(db: Db, name: string): Promise<VocabularyCollection> {
  const clean = name.trim().slice(0, 60);
  if (!clean) throw new ApiError("VALIDATION_ERROR", "Collection name is required.");
  if (db.mode === "memory") {
    const existing = db.store.collections.find(
      (c) => c.userId === db.userId && c.name.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) return existing;
    const col: VocabularyCollection = {
      id: crypto.randomUUID(),
      userId: db.userId,
      name: clean,
      createdAt: new Date().toISOString(),
    };
    db.store.collections.push(col);
    touchMemory(db);
    return col;
  }
  const { data, error } = await db.sb
    .from("vocabulary_collections")
    .insert({ user_id: db.userId, name: clean })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") {
      const { data: ex } = await db.sb
        .from("vocabulary_collections")
        .select("*")
        .eq("user_id", db.userId)
        .eq("name", clean)
        .maybeSingle();
      if (ex) return mapCollection(ex);
    }
    throw new DbError("vocab.collection.insert", error);
  }
  return mapCollection(data);
}

export async function deleteCollection(db: Db, id: string): Promise<void> {
  if (db.mode === "memory") {
    db.store.collections = db.store.collections.filter((c) => !(c.id === id && c.userId === db.userId));
    for (const item of db.store.vocabulary) {
      if (item.userId === db.userId && item.collectionId === id) item.collectionId = null;
    }
    touchMemory(db);
    return;
  }
  const { error } = await db.sb.from("vocabulary_collections").delete().eq("id", id).eq("user_id", db.userId);
  if (error) throw new DbError("vocab.collection.delete", error);
}

export async function listVocabulary(
  db: Db,
  filters: { search?: string; status?: VocabStatus; collectionId?: string; dueOnly?: boolean; limit?: number } = {},
): Promise<VocabularyItem[]> {
  const limit = filters.limit ?? 250;
  const nowIso = new Date().toISOString();

  if (db.mode === "memory") {
    const q = filters.search?.trim().toLowerCase();
    return db.store.vocabulary
      .filter((i) => {
        if (i.userId !== db.userId) return false;
        if (filters.status && i.status !== filters.status) return false;
        if (filters.collectionId && i.collectionId !== filters.collectionId) return false;
        if (filters.dueOnly && i.dueAt > nowIso) return false;
        if (q) {
          const hit =
            i.term.toLowerCase().includes(q) ||
            i.translation.toLowerCase().includes(q) ||
            i.definition.toLowerCase().includes(q) ||
            i.examples.some((ex) => ex.toLowerCase().includes(q));
          if (!hit) return false;
        }
        return true;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }

  let query = db.sb
    .from("vocabulary_items")
    .select("*")
    .eq("user_id", db.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.collectionId) query = query.eq("collection_id", filters.collectionId);
  if (filters.dueOnly) query = query.lte("due_at", nowIso);
  const { data, error } = await query;
  if (error) throw new DbError("vocab.list", error);
  let items = (data ?? []).map(mapItem);
  if (filters.search?.trim()) {
    const q = filters.search.trim().toLowerCase();
    items = items.filter(
      (i) =>
        i.term.toLowerCase().includes(q) ||
        i.translation.toLowerCase().includes(q) ||
        i.definition.toLowerCase().includes(q) ||
        i.examples.some((ex) => ex.toLowerCase().includes(q)),
    );
  }
  return items;
}

export async function getVocabularyItem(db: Db, id: string): Promise<VocabularyItem | null> {
  if (db.mode === "memory") {
    return db.store.vocabulary.find((i) => i.id === id && i.userId === db.userId) ?? null;
  }
  const { data, error } = await db.sb
    .from("vocabulary_items")
    .select("*")
    .eq("id", id)
    .eq("user_id", db.userId)
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new DbError("vocab.get", error);
  }
  return data ? mapItem(data) : null;
}

export interface CreateVocabInput {
  term: string;
  translation: string;
  definition?: string;
  partOfSpeech?: string | null;
  pronunciation?: string | null;
  examples?: string[];
  notes?: string | null;
  language: string;
  source?: VocabSource;
  sourceRef?: string | null;
  collectionId?: string | null;
}

export async function createVocabularyItem(db: Db, input: CreateVocabInput): Promise<{ item: VocabularyItem; created: boolean }> {
  const now = new Date().toISOString();
  const term = input.term.trim().slice(0, 200);
  if (!term) throw new ApiError("VALIDATION_ERROR", "Term is required.");

  if (db.mode === "memory") {
    const existing = db.store.vocabulary.find(
      (i) => i.userId === db.userId && i.language === input.language && i.term.toLowerCase() === term.toLowerCase(),
    );
    if (existing) {
      if (input.translation && !existing.translation) existing.translation = input.translation;
      if (input.examples?.length) {
        const merged = new Set([...existing.examples, ...input.examples]);
        existing.examples = Array.from(merged).slice(0, 5);
      }
      existing.updatedAt = now;
      touchMemory(db);
      return { item: existing, created: false };
    }
    const item: VocabularyItem = {
      id: crypto.randomUUID(),
      userId: db.userId,
      term,
      translation: input.translation.trim(),
      definition: (input.definition ?? "").trim(),
      partOfSpeech: input.partOfSpeech ?? null,
      pronunciation: input.pronunciation ?? null,
      examples: (input.examples ?? []).slice(0, 5),
      notes: input.notes ?? null,
      language: input.language,
      source: input.source ?? "custom",
      sourceRef: input.sourceRef ?? null,
      collectionId: input.collectionId ?? null,
      status: "new",
      easeFactor: 2.5,
      intervalDays: 0,
      repetitions: 0,
      lapses: 0,
      dueAt: now,
      lastReviewedAt: null,
      createdAt: now,
      updatedAt: now,
    };
    db.store.vocabulary.push(item);
    touchMemory(db);
    return { item, created: true };
  }

  const { data, error } = await db.sb
    .from("vocabulary_items")
    .insert({
      user_id: db.userId,
      term,
      translation: input.translation.trim(),
      definition: (input.definition ?? "").trim(),
      part_of_speech: input.partOfSpeech ?? null,
      pronunciation: input.pronunciation ?? null,
      examples: (input.examples ?? []).slice(0, 5),
      notes: input.notes ?? null,
      language: input.language,
      source: input.source ?? "custom",
      source_ref: input.sourceRef ?? null,
      collection_id: input.collectionId ?? null,
    })
    .select("*")
    .single();
  if (!error) return { item: mapItem(data), created: true };
  if (error.code === "23505") {
    const { data: existing } = await db.sb
      .from("vocabulary_items")
      .select("*")
      .eq("user_id", db.userId)
      .eq("language", input.language)
      .ilike("term", term)
      .maybeSingle();
    if (existing) return { item: mapItem(existing), created: false };
  }
  throw new DbError("vocab.insert", error);
}

export async function updateVocabularyItem(
  db: Db,
  id: string,
  patch: Partial<Pick<VocabularyItem, "term" | "translation" | "definition" | "partOfSpeech" | "pronunciation" | "examples" | "notes" | "collectionId">>,
): Promise<VocabularyItem> {
  if (db.mode === "memory") {
    const item = await getVocabularyItem(db, id);
    if (!item) throw new ApiError("NOT_FOUND", "Vocabulary item not found.");
    Object.assign(item, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)), {
      updatedAt: new Date().toISOString(),
    });
    touchMemory(db);
    return item;
  }
  const row: Record<string, unknown> = {};
  if (patch.term !== undefined) row.term = patch.term;
  if (patch.translation !== undefined) row.translation = patch.translation;
  if (patch.definition !== undefined) row.definition = patch.definition;
  if (patch.partOfSpeech !== undefined) row.part_of_speech = patch.partOfSpeech;
  if (patch.pronunciation !== undefined) row.pronunciation = patch.pronunciation;
  if (patch.examples !== undefined) row.examples = patch.examples;
  if (patch.notes !== undefined) row.notes = patch.notes;
  if (patch.collectionId !== undefined) row.collection_id = patch.collectionId;
  const { data, error } = await db.sb
    .from("vocabulary_items")
    .update(row)
    .eq("id", id)
    .eq("user_id", db.userId)
    .select("*")
    .maybeSingle();
  if (error) throw new DbError("vocab.update", error);
  if (!data) throw new ApiError("NOT_FOUND", "Vocabulary item not found.");
  return mapItem(data);
}

export async function deleteVocabularyItem(db: Db, id: string): Promise<void> {
  if (db.mode === "memory") {
    const before = db.store.vocabulary.length;
    db.store.vocabulary = db.store.vocabulary.filter((i) => !(i.id === id && i.userId === db.userId));
    if (db.store.vocabulary.length === before) throw new ApiError("NOT_FOUND", "Vocabulary item not found.");
    touchMemory(db);
    return;
  }
  const { error } = await db.sb.from("vocabulary_items").delete().eq("id", id).eq("user_id", db.userId);
  if (error) throw new DbError("vocab.delete", error);
}

export async function recordVocabularyReview(
  db: Db,
  item: VocabularyItem,
  next: Pick<VocabularyItem, "status" | "easeFactor" | "intervalDays" | "repetitions" | "lapses" | "dueAt" | "lastReviewedAt">,
  grade: ReviewGrade,
): Promise<VocabularyItem> {
  const now = next.lastReviewedAt ?? new Date().toISOString();
  if (db.mode === "memory") {
    const stored = await getVocabularyItem(db, item.id);
    if (!stored) throw new ApiError("NOT_FOUND", "Vocabulary item not found.");
    const previousInterval = stored.intervalDays;
    Object.assign(stored, next, { updatedAt: now });
    db.store.reviews.push({
      id: crypto.randomUUID(),
      userId: db.userId,
      itemId: item.id,
      grade,
      previousInterval,
      newInterval: next.intervalDays,
      reviewedAt: now,
    });
    touchMemory(db);
    return stored;
  }

  const { data, error } = await db.sb
    .from("vocabulary_items")
    .update({
      status: next.status,
      ease_factor: next.easeFactor,
      interval_days: next.intervalDays,
      repetitions: next.repetitions,
      lapses: next.lapses,
      due_at: next.dueAt,
      last_reviewed_at: now,
    })
    .eq("id", item.id)
    .eq("user_id", db.userId)
    .select("*")
    .single();
  if (error) throw new DbError("vocab.review.update", error);

  const { error: rErr } = await db.sb.from("vocabulary_reviews").insert({
    user_id: db.userId,
    item_id: item.id,
    grade,
    previous_interval: item.intervalDays,
    new_interval: next.intervalDays,
    reviewed_at: now,
  });
  if (rErr) throw new DbError("vocab.review.insert", rErr);
  return mapItem(data);
}

export async function countVocabularyStats(db: Db): Promise<{
  total: number;
  due: number;
  byStatus: Record<VocabStatus, number>;
}> {
  const items = await listVocabulary(db, { limit: 1000 });
  const nowIso = new Date().toISOString();
  const byStatus: Record<VocabStatus, number> = { new: 0, learning: 0, review: 0, mastered: 0 };
  let due = 0;
  for (const item of items) {
    byStatus[item.status]++;
    if (item.dueAt <= nowIso) due++;
  }
  return { total: items.length, due, byStatus };
}
