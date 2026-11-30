import type { Metadata } from "next";
import { buildPublicModelViews, describeAIProvider, getAllModelEndpoints } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { isLibreTranslateConfigured } from "@/lib/translate/libretranslate";
import { getI18n } from "@/lib/i18n/server";
import { SettingsView } from "@/components/settings/settings-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.settingsTitle };
}

export default async function SettingsPage() {
  const [ai, { storedUserModels, envModels }] = await Promise.all([
    describeAIProvider(),
    getAllModelEndpoints(),
  ]);
  const { userModels, envModels: publicEnvModels } = buildPublicModelViews(storedUserModels, envModels);

  return (
    <SettingsView
      ai={{
        configured: ai.configured,
        host: ai.host,
        model: ai.model,
        totalModels: ai.totalModels,
      }}
      initialUserModels={userModels}
      initialEnvModels={publicEnvModels}
      supabaseConfigured={isSupabaseConfigured()}
      libreTranslateConfigured={isLibreTranslateConfigured()}
    />
  );
}
