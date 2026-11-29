import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { ApiError, DbError } from "@/lib/api/http";
import type { TranslationEnrichment, TranslationProvider, TranslationRecord, TranslationStyle } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapTranslation(r: any): TranslationRecord {
  return {
    id: r.id,
    userId: r.user_id,
    sourceText: r.source_text,
    sourceLang: r.source_lang,
    detectedLang: r.detected_lang ?? null,
    targetLang: r.target_lang,
    style: r.style,
    translatedText: r.translated_text,
    provider: r.provider,
    enriched: Boolean(r.enriched),
    enrichment: (r.enrichment as TranslationEnrichment) ?? null,
    isFavorite: Boolean(r.is_favorite),
    createdAt: r.created_at,
  };
}

export async function listTranslations(
  db: Db,
  opts: { favoritesOnly?: boolean; limit?: number } = {},
): Promise<TranslationRecord[]> {
  const limit = opts.limit ?? 40;
  if (db.mode === "memory") {
    return db.store.translations
      .filter((t) => t.userId === db.userId && (!opts.favoritesOnly || t.isFavorite))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  let q = db.sb
    .from("translations")
    .select("*")
    .eq("user_id", db.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (opts.favoritesOnly) q = q.eq("is_favorite", true);
  const { data, error } = await q;
  if (error) throw new DbError("translations.list", error);
  return (data ?? []).map(mapTranslation);
}

export async function createTranslation(
  db: Db,
  input: {
    sourceText: string;
    sourceLang: string;
    detectedLang: string | null;
    targetLang: string;
    style: TranslationStyle;
    translatedText: string;
    provider: TranslationProvider;
    enriched: boolean;
    enrichment: TranslationEnrichment | null;
  },
): Promise<TranslationRecord> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const record: TranslationRecord = {
      id: crypto.randomUUID(),
      userId: db.userId,
      ...input,
      isFavorite: false,
      createdAt: now,
    };
    db.store.translations.push(record);
    touchMemory(db);
    return record;
  }
  const { data, error } = await db.sb
    .from("translations")
    .insert({
      user_id: db.userId,
      source_text: input.sourceText,
      source_lang: input.sourceLang,
      detected_lang: input.detectedLang,
      target_lang: input.targetLang,
      style: input.style,
      translated_text: input.translatedText,
      provider: input.provider,
      enriched: input.enriched,
      enrichment: input.enrichment,
      is_favorite: false,
    })
    .select("*")
    .single();
  if (error) throw new DbError("translations.insert", error);
  return mapTranslation(data);
}

export async function toggleFavoriteTranslation(db: Db, id: string, favorite?: boolean): Promise<TranslationRecord> {
  if (db.mode === "memory") {
    const rec = db.store.translations.find((t) => t.id === id && t.userId === db.userId);
    if (!rec) throw new ApiError("NOT_FOUND", "Translation not found.");
    rec.isFavorite = favorite ?? !rec.isFavorite;
    touchMemory(db);
    return rec;
  }
  const { data: current, error: gErr } = await db.sb
    .from("translations")
    .select("*")
    .eq("id", id)
    .eq("user_id", db.userId)
    .maybeSingle();
  if (gErr) throw new DbError("translations.get", gErr);
  if (!current) throw new ApiError("NOT_FOUND", "Translation not found.");
  const nextVal = favorite ?? !current.is_favorite;
  const { data, error } = await db.sb
    .from("translations")
    .update({ is_favorite: nextVal })
    .eq("id", id)
    .eq("user_id", db.userId)
    .select("*")
    .single();
  if (error) throw new DbError("translations.favorite", error);
  return mapTranslation(data);
}

export async function getTranslationCache(
  db: Db,
  cacheKey: string,
): Promise<{ provider: TranslationProvider; translatedText: string; detectedLang: string | null } | null> {
  if (db.mode === "memory") {
    const hit = db.store.translationCache.find((c) => c.key === cacheKey);
    if (!hit) return null;
    return {
      provider: hit.provider as TranslationProvider,
      translatedText: hit.translatedText,
      detectedLang: hit.detectedLang,
    };
  }
  const { data, error } = await db.sb.rpc("get_translation_cache", { p_key: cacheKey });
  if (error || !Array.isArray(data) || data.length === 0) return null;
  const row = data[0];
  return {
    provider: row.provider as TranslationProvider,
    translatedText: row.translated_text,
    detectedLang: row.detected_lang ?? null,
  };
}

export async function putTranslationCache(
  db: Db,
  cacheKey: string,
  value: { provider: TranslationProvider; translatedText: string; detectedLang: string | null },
): Promise<void> {
  if (db.mode === "memory") {
    const existing = db.store.translationCache.find((c) => c.key === cacheKey);
    const now = new Date().toISOString();
    if (existing) Object.assign(existing, value, { createdAt: now });
    else db.store.translationCache.push({ key: cacheKey, ...value, createdAt: now });
    touchMemory(db);
    return;
  }
  await db.sb.rpc("put_translation_cache", {
    p_key: cacheKey,
    p_provider: value.provider,
    p_text: value.translatedText,
    p_detected: value.detectedLang,
  });
}
