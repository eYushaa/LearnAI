import { ok, route } from "@/lib/api/http";
import { describeAIProvider } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { isLibreTranslateConfigured } from "@/lib/translate/libretranslate";

export const GET = route("system.status", async () => {
  return ok({
    ai: describeAIProvider(),
    supabaseConfigured: isSupabaseConfigured(),
    libreTranslateConfigured: isLibreTranslateConfigured(),
  });
});
