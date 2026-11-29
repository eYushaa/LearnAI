import "server-only";
import { env } from "@/lib/env";

export interface LibreTranslateResult {
  translatedText: string;
  detectedLang: string | null;
}

export function isLibreTranslateConfigured(): boolean {
  return Boolean(env.libreTranslateUrl);
}

/**
 * Calls a self-hosted or hosted LibreTranslate REST endpoint (`/translate`).
 * Returns `null` if unconfigured, unreachable, or the language pair is unsupported
 * so callers can cleanly fall back to the configured AI provider and report
 * the actual source honestly.
 */
export async function translateWithLibreTranslate(input: {
  text: string;
  sourceLang: string; // ISO 639-1 or "auto"
  targetLang: string;
}): Promise<LibreTranslateResult | null> {
  if (!env.libreTranslateUrl) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${env.libreTranslateUrl}/translate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        q: input.text,
        source: input.sourceLang,
        target: input.targetLang,
        format: "text",
        ...(env.libreTranslateApiKey ? { api_key: env.libreTranslateApiKey } : {}),
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (!res.ok) {
      await res.text().catch(() => "");
      return null;
    }

    const json = (await res.json()) as {
      translatedText?: string;
      detectedLanguage?: { language?: string };
    };
    if (typeof json.translatedText !== "string" || !json.translatedText.trim()) return null;

    return {
      translatedText: json.translatedText.trim(),
      detectedLang: json.detectedLanguage?.language ?? null,
    };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
