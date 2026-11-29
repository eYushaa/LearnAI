/**
 * Languages supported for learning and translation (ISO 639-1 codes).
 * Display names are produced with Intl.DisplayNames in the active UI locale.
 */
export const LANGUAGES = [
  "en",
  "tr",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "nl",
  "ru",
  "uk",
  "pl",
  "sv",
  "el",
  "ar",
  "fa",
  "hi",
  "ja",
  "ko",
  "zh",
  "id",
] as const;

export type LanguageCode = (typeof LANGUAGES)[number];

export function isLanguageCode(v: unknown): v is LanguageCode {
  return typeof v === "string" && (LANGUAGES as readonly string[]).includes(v);
}

const displayCache = new Map<string, Intl.DisplayNames>();

export function languageName(code: string, locale: string = "en"): string {
  try {
    let dn = displayCache.get(locale);
    if (!dn) {
      dn = new Intl.DisplayNames([locale], { type: "language" });
      displayCache.set(locale, dn);
    }
    const name = dn.of(code) ?? code;
    return name.charAt(0).toLocaleUpperCase(locale) + name.slice(1);
  } catch {
    return code;
  }
}

/** English language name — used inside AI prompts for consistency. */
export function languageNameEn(code: string): string {
  return languageName(code, "en");
}
