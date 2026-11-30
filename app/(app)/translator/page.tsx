import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getProfile } from "@/lib/db/profile";
import { listTranslations } from "@/lib/db/translations";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { TranslatorWorkspace } from "@/components/translator/translator-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.translator.title };
}

export default async function TranslatorPage() {
  let db;
  let profile;
  try {
    db = await getDb();
    profile = await getProfile(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[translator]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const history = await listTranslations(db, { limit: 30 }).catch(() => []);

  return (
    <TranslatorWorkspace
      defaultSource={profile.nativeLanguage ?? "auto"}
      defaultTarget={profile.targetLanguage ?? "en"}
      initialHistory={history}
    />
  );
}
