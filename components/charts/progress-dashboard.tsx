"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowRight, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader, Skeleton } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { formatMinutes, formatRelativeDate } from "@/lib/utils";
import { apiFetch, errorMessage } from "@/lib/api/client";
import type { AnalyticsOverview } from "@/lib/services/analytics";
import type { Recommendation } from "@/lib/types";

const ProgressCharts = dynamic(() => import("./progress-charts").then((m) => m.ProgressCharts), {
  ssr: false,
  loading: () => (
    <div className="grid gap-4 lg:grid-cols-2">
      <Skeleton className="h-72 w-full rounded-xl" />
      <Skeleton className="h-72 w-full rounded-xl" />
    </div>
  ),
});

export function ProgressDashboard({
  overview,
  initialRecommendations,
}: {
  overview: AnalyticsOverview;
  initialRecommendations: Recommendation[];
}) {
  const { t, locale } = useI18n();
  const [recommendations, setRecommendations] = React.useState(initialRecommendations);
  const [refreshing, setRefreshing] = React.useState(false);

  const hasActivity = overview.dailySeries.some((d) => d.minutes > 0);

  const weeklyData = overview.dailySeries.map((d) => ({
    label: d.day.slice(5),
    minutes: d.minutes,
  }));

  const skillData = overview.skillStats.map((s) => ({
    name: t.common.skills[s.skill],
    accuracy: s.accuracy,
  }));

  async function refreshRecs() {
    setRefreshing(true);
    try {
      const res = await apiFetch<{ items: Recommendation[] }>("/api/recommendations", { method: "POST" });
      setRecommendations(res.items);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader title={t.progress.title} description={t.progress.subtitle} />

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3 xl:grid-cols-6">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.completion}</p>
            <p className="mt-1 text-xl font-semibold">%{overview.curriculumPercent}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.level}</p>
            <p className="mt-1 text-xl font-semibold">{overview.currentLevel}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.completedLessons}</p>
            <p className="mt-1 text-xl font-semibold">
              {overview.completedLessons}/{overview.totalLessons}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.streak}</p>
            <p className="mt-1 text-xl font-semibold">{fmt(t.common.time.days, { n: overview.streakCurrent })}</p>
            <p className="text-[11px] text-muted-foreground">
              {fmt(t.progress.kpis.longestStreak, { n: overview.streakLongest })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.studyTime}</p>
            <p className="mt-1 text-xl font-semibold">{formatMinutes(overview.totalMinutes, locale)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs text-muted-foreground">{t.progress.kpis.vocabLearned}</p>
            <p className="mt-1 text-xl font-semibold">{overview.vocabTotal}</p>
            <p className="text-[11px] text-muted-foreground">
              {fmt(t.progress.kpis.vocabMastered, { n: overview.vocabByStatus.mastered })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts (lazy-loaded) */}
      <ProgressCharts
        hasActivity={hasActivity}
        weeklyData={weeklyData}
        skillData={skillData}
        exerciseAccuracy={overview.exerciseAccuracy}
      />

      {/* Strongest / Weakest & Recent Attempts */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>{t.progress.strongestTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.strongestSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.progress.noSkillData}</p>
            ) : (
              overview.strongestSkills.map((s) => (
                <div key={s.skill} className="flex items-center justify-between text-sm">
                  <span>{t.common.skills[s.skill]}</span>
                  <Badge variant="success">%{s.accuracy}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.progress.weakestTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {overview.weakestSkills.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.progress.noSkillData}</p>
            ) : (
              overview.weakestSkills.map((s) => (
                <div key={s.skill} className="flex items-center justify-between text-sm">
                  <span>{t.common.skills[s.skill]}</span>
                  <Badge variant="warning">%{s.accuracy}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t.progress.recentLessonsTitle}</CardTitle>
          </CardHeader>
          <CardContent>
            {overview.recentAttempts.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.progress.noAttempts}</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {overview.recentAttempts.slice(0, 5).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2">
                    <Link href={`/lessons/${a.nodeId}`} className="truncate hover:underline">
                      {a.nodeTitle}
                    </Link>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs text-muted-foreground">{formatRelativeDate(a.createdAt, locale)}</span>
                      <Badge variant={a.passed ? "success" : "neutral"}>%{a.score}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Recommendations */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{t.progress.recommendationsTitle}</CardTitle>
          <Button type="button" variant="secondary" size="sm" loading={refreshing} onClick={refreshRecs}>
            <RefreshCw className="size-3.5" /> {t.progress.refreshRecommendations}
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {recommendations.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t.progress.noRecommendations}</p>
          ) : (
            recommendations.map((rec) => (
              <Link
                key={rec.id}
                href={rec.href}
                className="flex items-start justify-between gap-3 rounded-lg border border-border p-3.5 transition-colors hover:bg-surface-muted"
              >
                <div className="space-y-1">
                  <p className="text-sm font-medium text-foreground">{rec.title}</p>
                  <p className="text-xs text-muted-foreground">{rec.description}</p>
                  <p className="text-[11px] text-subtle-foreground">
                    {t.progress.basisPrefix} {rec.basis}
                  </p>
                </div>
                <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground" />
              </Link>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
