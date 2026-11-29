"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, ArrowRight, Lock, Send } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { EmptyState, ErrorState, Skeleton } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { SectionRenderer } from "./section-renderer";
import { ExerciseCard } from "./exercise-card";
import { ResultsView } from "./results-view";
import type {
  ExerciseAnswerInput,
  ExerciseResult,
  LessonAttempt,
  NodeWithState,
  PublicExercise,
  PublicLesson,
} from "@/lib/types";

interface LessonPayload {
  locked: boolean;
  node: NodeWithState;
  lesson: PublicLesson | null;
  attempts: LessonAttempt[];
  targetLanguage?: string;
}

function isAnswered(ex: PublicExercise, val: ExerciseAnswerInput | undefined): boolean {
  if (!val || val.type !== ex.type) return false;
  switch (val.type) {
    case "multiple_choice":
      return Boolean(val.choice);
    case "fill_blank":
    case "translation":
    case "open_response":
      return val.text.trim().length > 0;
    case "ordering":
      return val.tokens.length > 0;
    case "matching":
      return val.pairs.length > 0;
  }
}

export function LessonPlayer({ nodeId }: { nodeId: string }) {
  const { t } = useI18n();
  const [data, setData] = React.useState<LessonPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);

  const [tab, setTab] = React.useState<"study" | "practice">("study");
  const [answers, setAnswers] = React.useState<Record<string, ExerciseAnswerInput>>({});
  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState<string | null>(null);

  const [attempt, setAttempt] = React.useState<LessonAttempt | null>(null);
  const [results, setResults] = React.useState<ExerciseResult[]>([]);
  const [completing, setCompleting] = React.useState(false);
  const [completion, setCompletion] = React.useState<{
    newlyUnlocked: NodeWithState[];
    nextNode: NodeWithState | null;
    revisionRecommendation: string;
  } | null>(null);

  const startedAtRef = React.useRef(Date.now());

  const load = React.useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const payload = await apiFetch<LessonPayload>(`/api/lessons/${nodeId}`);
      setData(payload);
      startedAtRef.current = Date.now();
    } catch (err) {
      setLoadError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }, [nodeId, t]);

  React.useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-4">
        <Card className="p-6">
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">{t.lesson.generatingTitle}</p>
            <p className="text-xs text-muted-foreground">{t.lesson.generatingDesc}</p>
          </div>
          <div className="mt-5 space-y-3">
            <Skeleton className="h-6 w-1/2" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-24 w-full" />
          </div>
        </Card>
      </div>
    );
  }

  if (loadError || !data) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/path">
            <ArrowLeft /> {t.lesson.backToPath}
          </Link>
        </Button>
        <ErrorState title={loadError ?? t.common.errors.generic} onRetry={load} retryLabel={t.common.actions.retry} />
      </div>
    );
  }

  if (data.locked || !data.lesson) {
    return (
      <div className="space-y-4">
        <Button asChild variant="ghost" size="sm">
          <Link href="/path">
            <ArrowLeft /> {t.lesson.backToPath}
          </Link>
        </Button>
        <Card>
          <EmptyState
            icon={Lock}
            title={t.lesson.lockedTitle}
            description={t.lesson.lockedDesc}
            action={
              data.node.missingPrerequisites.length > 0 ? (
                <ul className="text-xs text-muted-foreground">
                  {data.node.missingPrerequisites.map((p) => (
                    <li key={p}>• {p}</li>
                  ))}
                </ul>
              ) : undefined
            }
          />
        </Card>
      </div>
    );
  }

  const { node, lesson } = data;
  const exercises = lesson.content.exercises;
  const remainingCount = exercises.filter((ex) => !isAnswered(ex, answers[ex.id])).length;

  async function handleSubmit() {
    setSubmitError(null);
    if (remainingCount > 0) {
      setSubmitError(fmt(t.lesson.unansweredWarning, { remaining: remainingCount }));
      return;
    }
    setSubmitting(true);
    try {
      const durationSeconds = Math.max(15, Math.round((Date.now() - startedAtRef.current) / 1000));
      const res = await apiFetch<{ attempt: LessonAttempt; results: ExerciseResult[] }>(`/api/lessons/${nodeId}/submit`, {
        method: "POST",
        json: { answers: Object.values(answers), durationSeconds },
      });
      setAttempt(res.attempt);
      setResults(res.results);
      setCompletion(null);
    } catch (err) {
      setSubmitError(errorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleComplete() {
    if (!attempt) return;
    setCompleting(true);
    try {
      const res = await apiFetch<{
        newlyUnlocked: NodeWithState[];
        nextNode: NodeWithState | null;
        revisionRecommendation: string;
      }>(`/api/lessons/${nodeId}/complete`, {
        method: "POST",
        json: { attemptId: attempt.id },
      });
      setCompletion(res);
    } catch (err) {
      setSubmitError(errorMessage(err, t));
    } finally {
      setCompleting(false);
    }
  }

  function resetAttempt() {
    setAttempt(null);
    setResults([]);
    setCompletion(null);
    setAnswers({});
    setTab("practice");
    startedAtRef.current = Date.now();
  }

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="ghost" size="sm">
          <Link href="/path">
            <ArrowLeft /> {t.lesson.backToPath}
          </Link>
        </Button>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="accent">{node.difficulty}</Badge>
          <Badge variant="neutral">{t.common.lessonTypes[node.lessonType]}</Badge>
          <Badge variant="neutral">{t.common.source[lesson.source]}</Badge>
        </div>
      </div>

      <div className="space-y-1.5">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">{lesson.content.title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{lesson.content.intro}</p>
      </div>

      {attempt ? (
        <ResultsView
          attempt={attempt}
          results={results}
          completion={completion}
          completing={completing}
          onComplete={handleComplete}
          onRetry={resetAttempt}
        />
      ) : (
        <Tabs value={tab} onValueChange={(v) => setTab(v as "study" | "practice")}>
          <TabsList>
            <TabsTrigger value="study">{t.lesson.tabs.study}</TabsTrigger>
            <TabsTrigger value="practice">{fmt(t.lesson.tabs.practice, { count: exercises.length })}</TabsTrigger>
          </TabsList>

          <TabsContent value="study" className="space-y-4">
            {lesson.content.sections.map((section, idx) => (
              <SectionRenderer
                key={`${section.kind}-${idx}`}
                section={section}
                targetLanguage={data.targetLanguage ?? "en"}
                nodeId={node.id}
              />
            ))}

            <Card className="bg-surface-muted/40">
              <CardContent className="flex flex-col justify-between gap-3 pt-5 sm:flex-row sm:items-center">
                <p className="text-sm text-muted-foreground">{lesson.content.summary}</p>
                <Button type="button" variant="accent" className="shrink-0" onClick={() => setTab("practice")}>
                  {t.lesson.startPractice} <ArrowRight />
                </Button>
              </CardContent>
            </Card>

            {data.attempts.length > 0 && (
              <div className="rounded-xl border border-border bg-surface p-4">
                <p className="mb-2 text-xs font-medium text-muted-foreground">{t.lesson.previousAttempts}</p>
                <div className="flex flex-wrap gap-2">
                  {data.attempts.slice(0, 5).map((a) => (
                    <Badge key={a.id} variant={a.passed ? "success" : "neutral"}>
                      {fmt(t.lesson.attemptScore, { score: a.score, correct: a.correctCount, total: a.totalCount })}
                    </Badge>
                  ))}
                </div>
              </div>
            )}
          </TabsContent>

          <TabsContent value="practice" className="space-y-4">
            {exercises.map((ex, i) => (
              <ExerciseCard
                key={ex.id}
                exercise={ex}
                index={i}
                total={exercises.length}
                value={answers[ex.id]}
                onChange={(next) => setAnswers((prev) => ({ ...prev, [ex.id]: next }))}
              />
            ))}

            {submitError && <ErrorState title={submitError} />}

            <div className="flex items-center justify-between gap-3 pt-2">
              <Button type="button" variant="ghost" onClick={() => setTab("study")}>
                <ArrowLeft /> {t.lesson.backToStudy}
              </Button>
              <Button type="button" variant="accent" loading={submitting} onClick={handleSubmit}>
                <Send /> {submitting ? t.lesson.submitting : t.lesson.submitAnswers}
              </Button>
            </div>
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}
