import { redirect } from "next/navigation";
import { getDb, getSession } from "@/lib/auth/session";
import { getProfile } from "@/lib/db/profile";
import { getStreak } from "@/lib/db/activity";
import { countVocabularyStats } from "@/lib/db/vocabulary";
import { isAIConfigured } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const db = await getDb();
  const [profile, streak, vocabStats] = await Promise.all([
    getProfile(db),
    getStreak(db).catch(() => ({ userId: db.userId, current: 0, longest: 0, lastActiveDay: null })),
    countVocabularyStats(db).catch(() => ({ total: 0, due: 0, byStatus: { new: 0, learning: 0, review: 0, mastered: 0 } })),
  ]);

  return (
    <AppShell
      profile={profile}
      streakCurrent={streak.current}
      vocabDue={vocabStats.due}
      aiConfigured={isAIConfigured()}
      supabaseConfigured={isSupabaseConfigured()}
    >
      {children}
    </AppShell>
  );
}
