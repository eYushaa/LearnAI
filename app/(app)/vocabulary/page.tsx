import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getProfile } from "@/lib/db/profile";
import { listCollections, listVocabulary } from "@/lib/db/vocabulary";
import { getI18n } from "@/lib/i18n/server";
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
  const db = await getDb();
  const [profile, items, collections, sp] = await Promise.all([
    getProfile(db),
    listVocabulary(db, { limit: 300 }),
    listCollections(db),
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
