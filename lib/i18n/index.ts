import type { Locale } from "@/lib/types";
import common from "./messages/common";
import landing from "./messages/landing";
import auth from "./messages/auth";
import onboarding from "./messages/onboarding";
import path from "./messages/path";
import lesson from "./messages/lesson";
import translator from "./messages/translator";
import tutor from "./messages/tutor";
import vocabulary from "./messages/vocabulary";
import progress from "./messages/progress";
import dashboard from "./messages/dashboard";
import settings from "./messages/settings";
import legal from "./messages/legal";
import explore from "./messages/explore";

/**
 * Messages are split by feature namespace (lib/i18n/messages/<ns>.ts).
 * Each namespace exports `{ tr, en }` where `en` is typed as `typeof tr`,
 * so a missing English key is a TypeScript error.
 */
const namespaces = {
  common,
  landing,
  auth,
  onboarding,
  path,
  lesson,
  translator,
  tutor,
  vocabulary,
  progress,
  dashboard,
  settings,
  legal,
  explore,
};

type Namespaces = typeof namespaces;
export type Dictionary = { [K in keyof Namespaces]: Namespaces[K]["tr"] };
export type Namespace = keyof Dictionary;

const cache = new Map<Locale, Dictionary>();

export function getDictionary(locale: Locale): Dictionary {
  const hit = cache.get(locale);
  if (hit) return hit;
  const dict = Object.fromEntries(
    Object.entries(namespaces).map(([k, v]) => [k, v[locale]]),
  ) as Dictionary;
  cache.set(locale, dict);
  return dict;
}
