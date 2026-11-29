import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { listActivity } from "@/lib/db/activity";
import { listRecommendations } from "@/lib/db/recommendations";
import { refreshRecommendations } from "@/lib/ai/recommendations";
import { computeNodeStates } from "@/lib/services/progression";
import { getAnalyticsOverview } from "@/lib/services/analytics";
import { getI18n } from "@/lib/i18n/server";
import { DashboardView } from "@/components/dashboard/dashboard-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.common.nav.dashboard };
}

export default async function DashboardPage() {
  const db = await getDb();
  const ctx = await getLearnerContext(db);
  if (!ctx.profile.onboardingCompleted) {
    redirect("/onboarding");
  }

  const [path, overview, activity, existingRecs] = await Promise.all([
    getActivePath(db),
    getAnalyticsOverview(db, 14),
    listActivity(db, { limit: 6 }),
    listRecommendations(db),
  ]);

  let summary = null;
  if (path) {
    const nodes = await getNodes(db, path.id);
    const prog = await getProgress(
      db,
      nodes.map((n) => n.id),
    );
    summary = computeNodeStates(nodes, prog, path.startingLevel).summary;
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
