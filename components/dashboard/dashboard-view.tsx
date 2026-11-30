"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Flame,
  GitBranch,
  Languages,
  MessageSquare,
  Play,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Mascot } from "@/components/ui/mascot";
import { Progress } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { languageName } from "@/lib/languages";
import { formatMinutes, formatRelativeDate } from "@/lib/utils";
import type { AnalyticsOverview } from "@/lib/services/analytics";
import type {
  LearningActivity,
  LearningPath,
  PathProgressSummary,
  Profile,
  Recommendation,
} from "@/lib/types";

export function DashboardView({
  profile,
  dailyGoalMinutes,
  path,
  summary,
  overview,
  recommendations,
  recentActivity,
}: {
  profile: Profile;
  dailyGoalMinutes: number;
  path: LearningPath | null;
  summary: PathProgressSummary | null;
  overview: AnalyticsOverview;
  recommendations: Recommendation[];
  recentActivity: LearningActivity[];
}) {
  const { t, locale } = useI18n();
  const goalPct = Math.min(100, Math.round((overview.todayMinutes / Math.max(1, dailyGoalMinutes)) * 100));
  const goalDone = overview.todayMinutes >= dailyGoalMinutes;

  const welcome = profile.displayName
    ? fmt(t.dashboard.welcomeNamed, { name: profile.displayName })
    : t.dashboard.welcomeAnon;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1">
          <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[30px]">{welcome}</h1>
          <p className="text-sm font-medium text-muted-foreground">{t.dashboard.subtitle}</p>
        </div>
        {path && (
          <div className="flex items-center gap-2">
            <Badge variant="accent">
              {languageName(path.targetLanguage, locale)} · {overview.currentLevel}
            </Badge>
            <Button asChild variant="secondary" size="sm">
              <Link href="/path">
                <GitBranch /> {t.dashboard.continueCard.openPath}
              </Link>
            </Button>
          </div>
        )}
      </div>

      {/* Primary Row: Continue Learning Hero Banner + Daily Goal & Vocab */}
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <div className="flex items-center justify-between gap-3 border-b-2 border-accent-lip bg-accent px-5 py-3 text-white">
            <span className="text-xs font-extrabold uppercase tracking-wider">
              {t.dashboard.continueCard.eyebrow}
            </span>
            <Mascot size={36} mood="happy" />
          </div>
          <CardContent className="space-y-4 pt-5">
            {!path ? (
              <div className="space-y-3 py-2">
                <h2 className="text-lg font-extrabold text-foreground">{t.dashboard.continueCard.noPathTitle}</h2>
                <p className="text-sm font-medium text-muted-foreground">{t.dashboard.continueCard.noPathDesc}</p>
                <Button asChild variant="accent">
                  <Link href="/onboarding">
                    <Sparkles /> {t.path.startOnboarding}
                  </Link>
                </Button>
              </div>
            ) : summary?.nextNode ? (
              <>
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="accent">{summary.nextNode.difficulty}</Badge>
                      <Badge variant="neutral">{t.common.lessonTypes[summary.nextNode.lessonType]}</Badge>
                      <span className="text-xs font-bold text-muted-foreground">
                        {fmt(t.common.time.minutes, { n: summary.nextNode.estimatedMinutes })}
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-foreground">{summary.nextNode.title}</h2>
                    <p className="text-sm font-medium text-muted-foreground">{summary.nextNode.description}</p>
                  </div>
                  <Button asChild size="lg" variant="accent" className="shrink-0">
                    <Link href={`/lessons/${summary.nextNode.id}`}>
                      <Play className="fill-current" />
                      {summary.nextNode.status === "in_progress"
                        ? t.dashboard.continueCard.continueCta
                        : t.dashboard.continueCard.startCta}
                    </Link>
                  </Button>
                </div>
                <div className="space-y-2 border-t-2 border-border pt-4">
                  <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                    <span>{path.title}</span>
                    <span className="font-extrabold text-foreground">
                      {summary.completedNodes}/{summary.totalNodes} ({summary.percent}%)
                    </span>
                  </div>
                  <Progress value={summary.percent} label={path.title} />
                </div>
              </>
            ) : (
              <div className="space-y-3 py-2">
                <div className="flex items-center gap-2 text-success">
                  <CheckCircle2 className="size-5" />
                  <h2 className="text-lg font-extrabold text-foreground">{t.dashboard.continueCard.allDoneTitle}</h2>
                </div>
                <p className="text-sm font-medium text-muted-foreground">{t.dashboard.continueCard.allDoneDesc}</p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild variant="secondary" size="sm">
                    <Link href="/path">{t.dashboard.continueCard.openPath}</Link>
                  </Button>
                  <Button asChild variant="accent" size="sm">
                    <Link href="/tutor">{t.common.nav.tutor}</Link>
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Daily Goal + Vocab Review */}
        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="space-y-3 pt-5">
              <div className="flex items-center justify-between">
                <span className="text-sm font-extrabold text-foreground">{t.dashboard.dailyGoal.title}</span>
                <span className="inline-flex items-center gap-1 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-extrabold text-flame">
                  <Flame className="size-3.5 fill-flame" />
                  {fmt(t.dashboard.statsCard.daysUnit, { n: overview.streakCurrent })}
                </span>
              </div>
              <Progress value={goalPct} label={t.dashboard.dailyGoal.title} />
              <div className="flex items-center justify-between text-xs font-bold text-muted-foreground">
                <span>
                  {fmt(t.dashboard.dailyGoal.progress, { done: overview.todayMinutes, goal: dailyGoalMinutes })}
                </span>
                {goalDone && <span className="font-extrabold text-success">{t.dashboard.dailyGoal.completed}</span>}
              </div>
            </CardContent>
          </Card>

          <Card className="flex-1">
            <CardContent className="flex h-full flex-col justify-between gap-3 pt-5">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-extrabold text-foreground">{t.dashboard.vocabCard.title}</span>
                  <BookMarked className="size-4 text-flame" />
                </div>
                <p className="text-xs font-medium text-muted-foreground">
                  {overview.vocabDue > 0
                    ? fmt(t.dashboard.vocabCard.dueCount, { n: overview.vocabDue })
                    : t.dashboard.vocabCard.noneDue}
                </p>
              </div>
              <Button asChild variant={overview.vocabDue > 0 ? "primary" : "secondary"} size="sm" className="w-full">
                <Link href={overview.vocabDue > 0 ? "/vocabulary?review=1" : "/vocabulary"}>
                  {t.dashboard.vocabCard.cta}
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Tactile Stats Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-bold text-muted-foreground">{t.dashboard.statsCard.streak}</p>
            <p className="mt-1 text-2xl font-extrabold text-flame">
              {fmt(t.dashboard.statsCard.daysUnit, { n: overview.streakCurrent })}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-bold text-muted-foreground">{t.dashboard.statsCard.completion}</p>
            <p className="mt-1 text-2xl font-extrabold text-accent">%{overview.curriculumPercent}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-bold text-muted-foreground">{t.dashboard.statsCard.accuracy}</p>
            <p className="mt-1 text-2xl font-extrabold text-sky">
              {overview.exerciseAccuracy !== null ? `%${overview.exerciseAccuracy}` : "—"}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-4">
            <p className="text-xs font-bold text-muted-foreground">{t.dashboard.statsCard.totalTime}</p>
            <p className="mt-1 text-2xl font-extrabold text-purple">{formatMinutes(overview.totalMinutes, locale)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Recommendations + Recent Activity */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t.dashboard.recommendationsTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {recommendations.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.progress.noRecommendations}</p>
            ) : (
              recommendations.slice(0, 3).map((rec) => (
                <Link
                  key={rec.id}
                  href={rec.href}
                  className="flex items-start justify-between gap-3 rounded-lg border border-border p-3 transition-colors hover:bg-surface-muted"
                >
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium text-foreground">{rec.title}</p>
                    <p className="text-xs text-muted-foreground">{rec.description}</p>
                  </div>
                  <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                </Link>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>{t.dashboard.recentActivityTitle}</CardTitle>
              <CardDescription>{t.dashboard.quickActionsTitle}</CardDescription>
            </div>
            <div className="flex gap-1.5">
              <Button asChild size="sm" variant="ghost">
                <Link href="/translator">
                  <Languages /> {t.common.nav.translator}
                </Link>
              </Button>
              <Button asChild size="sm" variant="ghost">
                <Link href="/tutor">
                  <MessageSquare /> {t.common.nav.tutor}
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {recentActivity.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t.dashboard.emptyActivity}</p>
            ) : (
              <ul className="divide-y divide-border">
                {recentActivity.slice(0, 5).map((act) => (
                  <li key={act.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground">{act.label || act.kind}</p>
                      <p className="text-xs text-muted-foreground">{formatRelativeDate(act.occurredAt, locale)}</p>
                    </div>
                    <Badge variant="neutral">{fmt(t.common.time.minutes, { n: Math.max(1, Math.round(act.minutes)) })}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
