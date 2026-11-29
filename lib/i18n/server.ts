import "server-only";
import { cookies, headers } from "next/headers";
import type { Locale } from "@/lib/types";
import { DEFAULT_LOCALE, LOCALE_COOKIE, isLocale } from "./config";
import { getDictionary, type Dictionary } from "./index";

/**
 * Resolves the UI locale: explicit cookie → Accept-Language (tr/en) → Turkish.
 */
export async function getLocale(): Promise<Locale> {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(LOCALE_COOKIE)?.value;
  if (isLocale(fromCookie)) return fromCookie;
  const accept = (await headers()).get("accept-language") ?? "";
  const primary = accept.split(",")[0]?.trim().slice(0, 2).toLowerCase();
  if (primary === "en") return "en";
  return DEFAULT_LOCALE;
}

export async function getI18n(): Promise<{ locale: Locale; t: Dictionary }> {
  const locale = await getLocale();
  return { locale, t: getDictionary(locale) };
}
