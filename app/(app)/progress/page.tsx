import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getLearnerContext } from "@/lib/db/profile";
import { listRecommendations } from "@/lib/db/recommendations";
import { refreshRecommendations } from "@/lib/ai/recommendations";
import { getAnalyticsOverview, type AnalyticsOverview } from "@/lib/services/analytics";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { ProgressDashboard } from "@/components/charts/progress-dashboard";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.progress.title };
}

export default async function ProgressPage() {
  let db;
  let ctx;
  try {
    db = await getDb();
    ctx = await getLearnerContext(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[progress]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const fallbackOverview: AnalyticsOverview = {
    curriculumPercent: 0,
    completedLessons: 0,
    totalLessons: 0,
    currentLevel: ctx.profile.currentLevel ?? "A1",
    streakCurrent: 0,
    streakLongest: 0,
    totalMinutes: 0,
    todayMinutes: 0,
    vocabTotal: 0,
    vocabDue: 0,
    vocabByStatus: { new: 0, learning: 0, review: 0, mastered: 0 },
    exerciseAccuracy: null,
    totalExercisesAnswered: 0,
    skillStats: [],
    strongestSkills: [],
    weakestSkills: [],
    recentAttempts: [],
    dailySeries: [],
  };

  const [overview, existingRecs] = await Promise.all([
    getAnalyticsOverview(db, 14).catch((err) => {
      console.error("[progress:overview]", err instanceof Error ? err.message : err);
      return fallbackOverview;
    }),
    listRecommendations(db).catch(() => []),
  ]);

  const recommendations =
    existingRecs.length > 0 ? existingRecs : await refreshRecommendations(db, ctx).catch(() => []);

  return <ProgressDashboard overview={overview} initialRecommendations={recommendations} />;
}
