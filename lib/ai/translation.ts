import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import type { LearnerContext } from "@/lib/db/profile";
import { getTranslationCache, putTranslationCache } from "@/lib/db/translations";
import { translateWithLibreTranslate } from "@/lib/translate/libretranslate";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { TranslationAISchema } from "./schemas";
import { translationPrompt } from "./prompts";
import { buildDemoTranslation } from "@/lib/demo/generators";
import type { TranslationEnrichment, TranslationProvider, TranslationStyle } from "@/lib/types";

export interface TranslateInput {
  text: string;
  sourceLang: string; // ISO 639-1 or "auto"
  targetLang: string;
  style: TranslationStyle;
  includeLiteral: boolean;
  enrich: boolean;
}

export interface TranslateOutput {
  translatedText: string;
  detectedLang: string | null;
  provider: TranslationProvider;
  enriched: boolean;
  enrichment: TranslationEnrichment | null;
  cached: boolean;
}

function cacheKeyFor(input: TranslateInput, aiConfigured: boolean): string {
  const payload = JSON.stringify({
    t: input.text,
    s: input.sourceLang,
    d: input.targetLang,
    st: input.style,
    l: input.includeLiteral,
    e: input.enrich,
    ai: aiConfigured,
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

/**
 * Orchestrates translation honestly across:
 *  1. Baseline via LibreTranslate (when configured & language pair supported).
 *  2. Contextual enrichment / tone adaptation / fallback via the OpenAI-compatible model.
 *  3. Clearly labeled DEMO MODE fallback when neither LibreTranslate nor AI is configured.
 *
 * Never claims a translation came from LibreTranslate if AI or Demo actually produced it.
 */
export async function performTranslation(
  db: Db,
  input: TranslateInput,
  ctx: LearnerContext,
): Promise<TranslateOutput> {
  const aiReady = await isAIConfigured();
  const key = cacheKeyFor(input, aiReady);

  // Check baseline cache only when enrichment isn't requested or AI isn't needed;
  // full enriched results are stored per-user in `translations`, while baseline
  // machine translations are cached in `translation_cache`.
  let baselineText: string | null = null;
  let detectedLang: string | null = null;
  let baselineProvider: TranslationProvider | null = null;

  const baseKey = crypto
    .createHash("sha256")
    .update(`${input.sourceLang}:${input.targetLang}:${input.text}`)
    .digest("hex");
  const cachedBase = await getTranslationCache(db, baseKey);
  let fromCache = false;

  if (cachedBase) {
    baselineText = cachedBase.translatedText;
    detectedLang = cachedBase.detectedLang;
    baselineProvider = cachedBase.provider;
    fromCache = true;
  } else {
    const lt = await translateWithLibreTranslate({
      text: input.text,
      sourceLang: input.sourceLang,
      targetLang: input.targetLang,
    });
    if (lt) {
      baselineText = lt.translatedText;
      detectedLang = lt.detectedLang;
      baselineProvider = "libretranslate";
      await putTranslationCache(db, baseKey, {
        provider: "libretranslate",
        translatedText: lt.translatedText,
        detectedLang: lt.detectedLang,
      }).catch(() => undefined);
    }
  }

  // Case A: LibreTranslate succeeded and user didn't ask for AI enrichment/custom non-natural style.
  if (baselineText && baselineProvider === "libretranslate" && !input.enrich && input.style === "natural" && !input.includeLiteral) {
    return {
      translatedText: baselineText,
      detectedLang,
      provider: "libretranslate",
      enriched: false,
      enrichment: null,
      cached: fromCache,
    };
  }

  // Case B: AI provider is configured -> enrich LibreTranslate baseline or translate via AI fallback.
  if (aiReady) {
    const { data } = await generateStructured({
      operation: "translation.enrich",
      messages: translationPrompt({
        text: input.text,
        sourceLang: input.sourceLang,
        targetLang: input.targetLang,
        style: input.style,
        baselineText,
        includeLiteral: input.includeLiteral,
        enrich: input.enrich,
        ctx,
      }),
      schema: TranslationAISchema,
      temperature: 0.3,
      maxTokens: 2500,
    });

    const provider: TranslationProvider = baselineProvider === "libretranslate" ? "libretranslate" : "ai";
    if (!baselineText && provider === "ai") {
      await putTranslationCache(db, baseKey, {
        provider: "ai",
        translatedText: data.translatedText,
        detectedLang: data.detectedLang ?? null,
      }).catch(() => undefined);
    }

    const enrichment: TranslationEnrichment | null =
      input.enrich || input.includeLiteral
        ? {
            literal: data.literal || undefined,
            alternatives: data.alternatives,
            formal: data.formal || undefined,
            informal: data.informal || undefined,
            grammar: data.grammar,
            vocabulary: data.vocabulary,
            context: data.context || undefined,
            examples: data.examples,
            usage: data.usage || undefined,
          }
        : null;

    void key;
    return {
      translatedText: data.translatedText,
      detectedLang: detectedLang ?? data.detectedLang ?? null,
      provider,
      enriched: true,
      enrichment,
      cached: fromCache && provider === "libretranslate",
    };
  }

  // Case C: AI is NOT configured. If LibreTranslate gave a baseline, return it honestly without fake AI enrichment.
  if (baselineText && baselineProvider === "libretranslate") {
    return {
      translatedText: baselineText,
      detectedLang,
      provider: "libretranslate",
      enriched: false,
      enrichment: null,
      cached: fromCache,
    };
  }

  // Case D: Neither LibreTranslate nor AI is available -> Demo fallback.
  const demo = buildDemoTranslation({
    text: input.text,
    sourceLang: input.sourceLang,
    targetLang: input.targetLang,
    style: input.style,
    uiLocale: ctx.profile.uiLocale,
    baselineText,
    detectedLang,
  });

  return {
    translatedText: demo.translatedText,
    detectedLang: demo.detectedLang,
    provider: "demo",
    enriched: false,
    enrichment: input.enrich || input.includeLiteral ? demo.enrichment : null,
    cached: false,
  };
}
