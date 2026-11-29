import type { Locale } from "@/lib/types";

export const LOCALES: Locale[] = ["tr", "en"];
export const DEFAULT_LOCALE: Locale = "tr";
export const LOCALE_COOKIE = "lp_locale";

export function isLocale(value: unknown): value is Locale {
  return value === "tr" || value === "en";
}

/** Simple `{name}` interpolation. */
export function fmt(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}
