"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, RotateCw, Sparkles, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Mascot } from "@/components/ui/mascot";
import { useI18n } from "@/lib/i18n/client";
import type { ExerciseResult, LessonAttempt, NodeWithState } from "@/lib/types";

export function ResultsView({
  attempt,
  results,
  completion,
  completing,
  onComplete,
  onRetry,
}: {
  attempt: LessonAttempt;
  results: ExerciseResult[];
  completion: {
    newlyUnlocked: NodeWithState[];
    nextNode: NodeWithState | null;
    revisionRecommendation: string;
  } | null;
  completing: boolean;
  onComplete: () => void;
  onRetry: () => void;
}) {
  const { t } = useI18n();

  return (
    <div className="space-y-5">
      <Card className={attempt.passed ? "overflow-hidden border-accent-lip" : "overflow-hidden"}>
        {attempt.passed && <div className="h-2 w-full bg-accent" />}
        <CardContent className="flex flex-col justify-between gap-4 pt-6 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <Mascot size={62} mood={attempt.passed ? "celebrate" : "thinking"} />
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                {attempt.passed ? (
                  <CheckCircle2 className="size-5 text-success" />
                ) : (
                  <Sparkles className="size-5 text-sky" />
                )}
                <h2 className="text-xl font-extrabold text-foreground">
                  {attempt.passed ? t.lesson.results.passedTitle : t.lesson.results.reviewTitle}
                </h2>
              </div>
              <p className="text-sm font-medium text-muted-foreground">{attempt.summary}</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="rounded-2xl border-2 border-border bg-surface-muted/50 px-4 py-2 text-center">
              <p className="text-[11px] font-bold text-muted-foreground">{t.lesson.results.scoreLabel}</p>
              <p className="text-2xl font-extrabold text-accent">%{attempt.score}</p>
            </div>
            <div className="rounded-2xl border-2 border-border bg-surface-muted/50 px-4 py-2 text-center">
              <p className="text-[11px] font-bold text-muted-foreground">{t.lesson.results.correctLabel}</p>
              <p className="text-2xl font-extrabold text-sky">
                {attempt.correctCount}/{attempt.totalCount}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      {attempt.weakAreas.length > 0 && (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">{t.lesson.results.weakAreasTitle}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-1.5">
            {attempt.weakAreas.map((w) => (
              <Badge key={w} variant="warning">
                {w}
              </Badge>
            ))}
          </CardContent>
        </Card>
      )}

      {completion && (
        <Card className="border-accent/35 bg-accent-soft/30">
          <CardContent className="space-y-3 pt-5">
            <div>
              <p className="text-xs font-medium text-accent">{t.lesson.results.revisionTitle}</p>
              <p className="mt-1 text-sm text-foreground">{completion.revisionRecommendation}</p>
            </div>
            {completion.newlyUnlocked.length > 0 && (
              <div className="space-y-1.5 border-t border-border pt-3">
                <p className="text-xs font-medium text-muted-foreground">{t.lesson.results.unlockedTitle}</p>
                <div className="flex flex-wrap gap-2">
                  {completion.newlyUnlocked.map((n) => (
                    <Button key={n.id} asChild size="sm" variant="secondary">
                      <Link href={`/lessons/${n.id}`}>
                        {n.title} <ArrowRight />
                      </Link>
                    </Button>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap items-center gap-2.5">
        {!completion ? (
          <Button type="button" variant="accent" loading={completing} onClick={onComplete}>
            {completing ? t.lesson.results.completing : t.lesson.results.completeAction}
          </Button>
        ) : (
          completion.nextNode && (
            <Button asChild variant="accent">
              <Link href={`/lessons/${completion.nextNode.id}`}>
                {t.lesson.results.nextLesson} <ArrowRight />
              </Link>
            </Button>
          )
        )}
        <Button type="button" variant="secondary" onClick={onRetry}>
          <RotateCw /> {t.lesson.results.retryLesson}
        </Button>
        <Button asChild variant="ghost">
          <Link href="/path">{t.lesson.backToPath}</Link>
        </Button>
      </div>

      {/* Per-question breakdown */}
      <Card>
        <CardHeader>
          <CardTitle>{t.lesson.results.feedbackTitle}</CardTitle>
        </CardHeader>
        <CardContent className="divide-y divide-border">
          {results.map((r, i) => (
            <div key={r.exerciseId} className="space-y-1.5 py-3.5 first:pt-0 last:pb-0 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 font-medium text-foreground">
                  {r.correct ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <XCircle className="size-4 text-danger" />
                  )}
                  #{i + 1} · {r.topic}
                </span>
                <Badge variant={r.correct ? "success" : "danger"}>{Math.round(r.score * 100)}%</Badge>
              </div>
              {r.userAnswer && (
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground">{t.lesson.results.yourAnswer}:</strong> {r.userAnswer}
                </p>
              )}
              {!r.correct && r.expected && (
                <p className="text-xs text-muted-foreground">
                  <strong className="text-foreground">{t.lesson.results.expected}:</strong> {r.expected}
                </p>
              )}
              {r.improved && (
                <p className="text-xs text-accent">
                  <strong>{t.lesson.results.improved}:</strong> {r.improved}
                </p>
              )}
              <p className="text-xs text-muted-foreground">{r.feedback}</p>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
