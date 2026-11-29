import "server-only";

/**
 * Server-side environment access. Nothing in this module is ever sent to the
 * browser (enforced by the "server-only" import).
 */
export const env = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() || "",
  libreTranslateUrl: process.env.LIBRETRANSLATE_URL?.trim().replace(/\/+$/, "") || "",
  libreTranslateApiKey: process.env.LIBRETRANSLATE_API_KEY?.trim() || "",
  siteUrl: process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "") || "http://localhost:3000",
};

/** True when Supabase is configured; otherwise the app runs on the demo store. */
export function isSupabaseConfigured(): boolean {
  return Boolean(env.supabaseUrl && env.supabaseAnonKey);
}
