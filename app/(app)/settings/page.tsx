import type { Metadata } from "next";
import { describeAIProvider } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { isLibreTranslateConfigured } from "@/lib/translate/libretranslate";
import { getI18n } from "@/lib/i18n/server";
import { SettingsView } from "@/components/settings/settings-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.settingsTitle };
}

export default async function SettingsPage() {
  return (
    <SettingsView
      ai={describeAIProvider()}
      supabaseConfigured={isSupabaseConfigured()}
      libreTranslateConfigured={isLibreTranslateConfigured()}
    />
  );
}
