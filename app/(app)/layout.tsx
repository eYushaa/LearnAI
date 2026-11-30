import { redirect } from "next/navigation";
import { AuthError, getDb, getSession } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getProfile } from "@/lib/db/profile";
import { getStreak } from "@/lib/db/activity";
import { countVocabularyStats } from "@/lib/db/vocabulary";
import { isAIConfigured } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { AppShell } from "@/components/layout/app-shell";
import { DbErrorView } from "@/components/ui/db-error-view";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  let db;
  let profile;
  try {
    db = await getDb();
    profile = await getProfile(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[app:layout]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const [aiConfigured, streak, vocabStats] = await Promise.all([
    isAIConfigured(),
    getStreak(db).catch(() => ({ userId: db.userId, current: 0, longest: 0, lastActiveDay: null })),
    countVocabularyStats(db).catch(() => ({ total: 0, due: 0, byStatus: { new: 0, learning: 0, review: 0, mastered: 0 } })),
  ]);

  return (
    <AppShell
      profile={profile}
      streakCurrent={streak.current}
      vocabDue={vocabStats.due}
      aiConfigured={aiConfigured}
      supabaseConfigured={isSupabaseConfigured()}
    >
      {children}
    </AppShell>
  );
}
