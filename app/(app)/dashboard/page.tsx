import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { listActivity } from "@/lib/db/activity";
import { listRecommendations } from "@/lib/db/recommendations";
import { refreshRecommendations } from "@/lib/ai/recommendations";
import { computeNodeStates } from "@/lib/services/progression";
import { getAnalyticsOverview, type AnalyticsOverview } from "@/lib/services/analytics";
import { getI18n } from "@/lib/i18n/server";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { DbErrorView } from "@/components/ui/db-error-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.common.nav.dashboard };
}

export default async function DashboardPage() {
  let db;
  let ctx;
  try {
    db = await getDb();
    ctx = await getLearnerContext(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[dashboard]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  if (!ctx.profile.onboardingCompleted) {
    redirect("/onboarding");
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

  const [path, overview, activity, existingRecs] = await Promise.all([
    getActivePath(db).catch((err) => {
      console.error("[dashboard:activePath]", err instanceof Error ? err.message : err);
      return null;
    }),
    getAnalyticsOverview(db, 14).catch((err) => {
      console.error("[dashboard:overview]", err instanceof Error ? err.message : err);
      return fallbackOverview;
    }),
    listActivity(db, { limit: 6 }).catch((err) => {
      console.error("[dashboard:activity]", err instanceof Error ? err.message : err);
      return [];
    }),
    listRecommendations(db).catch((err) => {
      console.error("[dashboard:recommendations]", err instanceof Error ? err.message : err);
      return [];
    }),
  ]);

  let summary = null;
  if (path) {
    try {
      const nodes = await getNodes(db, path.id);
      const prog = await getProgress(
        db,
        nodes.map((n) => n.id),
      );
      summary = computeNodeStates(nodes, prog, path.startingLevel).summary;
    } catch (err) {
      console.error("[dashboard:summary]", err instanceof Error ? err.message : err);
    }
  }

  const recommendations =
    existingRecs.length > 0 ? existingRecs : await refreshRecommendations(db, ctx).catch(() => []);

  return (
    <DashboardView
      profile={ctx.profile}
      dailyGoalMinutes={ctx.preferences?.dailyMinutes ?? 15}
      path={path}
      summary={summary}
      overview={overview}
      recommendations={recommendations}
      recentActivity={activity}
    />
  );
}
