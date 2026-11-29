import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getProfile } from "@/lib/db/profile";
import { listTranslations } from "@/lib/db/translations";
import { getI18n } from "@/lib/i18n/server";
import { TranslatorWorkspace } from "@/components/translator/translator-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.translator.title };
}

export default async function TranslatorPage() {
  const db = await getDb();
  const [profile, history] = await Promise.all([getProfile(db), listTranslations(db, { limit: 30 })]);

  return (
    <TranslatorWorkspace
      defaultSource={profile.nativeLanguage ?? "auto"}
      defaultTarget={profile.targetLanguage ?? "en"}
      initialHistory={history}
    />
  );
}
