import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { listRecommendations } from "@/lib/db/recommendations";
import { refreshRecommendations } from "@/lib/ai/recommendations";
import { getAnalyticsOverview } from "@/lib/services/analytics";
import { getI18n } from "@/lib/i18n/server";
import { ProgressDashboard } from "@/components/charts/progress-dashboard";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.progress.title };
}

export default async function ProgressPage() {
  const db = await getDb();
  const [ctx, overview, existingRecs] = await Promise.all([
    getLearnerContext(db),
    getAnalyticsOverview(db, 14),
    listRecommendations(db),
  ]);

  const recommendations =
    existingRecs.length > 0 ? existingRecs : await refreshRecommendations(db, ctx).catch(() => []);

  return <ProgressDashboard overview={overview} initialRecommendations={recommendations} />;
}
