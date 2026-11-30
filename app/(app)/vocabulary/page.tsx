import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getProfile } from "@/lib/db/profile";
import { listCollections, listVocabulary } from "@/lib/db/vocabulary";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { VocabularyWorkspace } from "@/components/vocabulary/vocabulary-workspace";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.vocabulary.title };
}

export default async function VocabularyPage({
  searchParams,
}: {
  searchParams: Promise<{ review?: string }>;
}) {
  let db;
  let profile;
  try {
    db = await getDb();
    profile = await getProfile(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[vocabulary]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const [items, collections, sp] = await Promise.all([
    listVocabulary(db, { limit: 300 }).catch(() => []),
    listCollections(db).catch(() => []),
    searchParams,
  ]);

  return (
    <VocabularyWorkspace
      initialItems={items}
      initialCollections={collections}
      targetLanguage={profile.targetLanguage ?? "en"}
      startInReview={sp.review === "1"}
    />
  );
}
