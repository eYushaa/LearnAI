import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { cleanText } from "@/lib/security/sanitize";
import { getLearnerContext } from "@/lib/db/profile";
import { createTranslation } from "@/lib/db/translations";
import { logActivity } from "@/lib/db/activity";
import { performTranslation } from "@/lib/ai/translation";
import { TRANSLATION_STYLES } from "@/lib/types";

export const maxDuration = 60;

const TranslateSchema = z.object({
  text: z.string().min(1).max(4000),
  sourceLang: z.string().min(2).max(12).default("auto"),
  targetLang: z.string().min(2).max(12),
  style: z.enum(TRANSLATION_STYLES).default("natural"),
  includeLiteral: z.boolean().default(true),
  enrich: z.boolean().default(true),
});

export const POST = route("translate.post", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, TranslateSchema);
  const text = cleanText(body.text, 4000);
  if (!text) throw new ApiError("VALIDATION_ERROR", "Text cannot be empty.");
  if (body.sourceLang !== "auto" && body.sourceLang === body.targetLang) {
    throw new ApiError("VALIDATION_ERROR", "Source and target languages must differ.");
  }

  await enforceRateLimit(db, "translate");

  const ctx = await getLearnerContext(db);
  const result = await performTranslation(
    db,
    {
      text,
      sourceLang: body.sourceLang,
      targetLang: body.targetLang,
      style: body.style,
      includeLiteral: body.includeLiteral,
      enrich: body.enrich,
    },
    ctx,
  );

  const saved = await createTranslation(db, {
    sourceText: text,
    sourceLang: body.sourceLang,
    detectedLang: result.detectedLang,
    targetLang: body.targetLang,
    style: body.style,
    translatedText: result.translatedText,
    provider: result.provider,
    enriched: result.enriched,
    enrichment: result.enrichment,
  });

  await logActivity(db, {
    kind: "translation",
    minutes: 1,
    refId: saved.id,
    label: text.slice(0, 60),
  });

  return ok({ translation: saved, cached: result.cached });
});
