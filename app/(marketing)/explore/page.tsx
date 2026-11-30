import type { Metadata } from "next";
import { getSession } from "@/lib/auth/session";
import { getI18n } from "@/lib/i18n/server";
import { fetchDictionaryWord, fetchOpenLibraryBooks } from "@/lib/external/open-apis";
import { ExploreWorkspace } from "@/components/explore/explore-workspace";

export const revalidate = 1800;

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: t.explore.title,
    description: t.explore.subtitle,
  };
}

export default async function ExplorePage() {
  const initialWord = "algorithm";
  const initialTopic = "programming";

  const [session, dictRes, booksRes] = await Promise.all([
    getSession(),
    fetchDictionaryWord(initialWord).catch(() => ({
      found: false,
      entry: null,
      provider: null,
      sourceUrl: null,
    })),
    fetchOpenLibraryBooks(initialTopic, 8).catch(() => []),
  ]);

  return (
    <ExploreWorkspace
      initialWord={initialWord}
      initialEntry={dictRes.entry}
      initialProvider={dictRes.provider}
      initialSourceUrl={dictRes.sourceUrl}
      initialTopic={initialTopic}
      initialBooks={booksRes}
      signedIn={Boolean(session)}
    />
  );
}
