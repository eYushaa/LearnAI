"use client";

import * as React from "react";
import { ArrowLeft, CheckCircle2, Eye } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { apiFetch, errorMessage } from "@/lib/api/client";
import type { ReviewGrade, VocabularyItem } from "@/lib/types";

export function ReviewSession({
  dueItems,
  onReviewed,
  onExit,
}: {
  dueItems: VocabularyItem[];
  onReviewed: (updated: VocabularyItem) => void;
  onExit: () => void;
}) {
  const { t } = useI18n();
  const [queue, setQueue] = React.useState<VocabularyItem[]>(dueItems);
  const [revealed, setRevealed] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);

  const current = queue[0];

  async function grade(g: ReviewGrade) {
    if (!current || submitting) return;
    setSubmitting(true);
    try {
      const res = await apiFetch<{ item: VocabularyItem }>("/api/vocabulary/review", {
        method: "POST",
        json: { itemId: current.id, grade: g },
      });
      onReviewed(res.item);
      setRevealed(false);
      // If forgotten (Again = 0), re-queue at the end of the session; otherwise advance.
      setQueue((prev) => (g === 0 ? [...prev.slice(1), res.item] : prev.slice(1)));
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  if (!current) {
    return (
      <Card className="mx-auto max-w-xl p-8 text-center">
        <div className="flex flex-col items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-xl bg-success-soft text-success">
            <CheckCircle2 className="size-6" />
          </div>
          <h2 className="text-lg font-semibold text-foreground">{t.vocabulary.review.doneTitle}</h2>
          <p className="text-sm text-muted-foreground">{t.vocabulary.review.doneDesc}</p>
          <Button type="button" variant="primary" onClick={onExit} className="mt-2">
            <ArrowLeft /> {t.vocabulary.review.backToList}
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <Button type="button" variant="ghost" size="sm" onClick={onExit}>
          <ArrowLeft /> {t.vocabulary.review.backToList}
        </Button>
        <Badge variant="neutral">{fmt(t.vocabulary.review.remaining, { n: queue.length })}</Badge>
      </div>

      <Card className="overflow-hidden">
        <CardContent className="flex min-h-[280px] flex-col justify-between gap-6 p-6 sm:p-8">
          <div className="space-y-2 text-center pt-4">
            <Badge variant="accent">{t.vocabulary.statuses[current.status]}</Badge>
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{current.term}</h2>
            {current.pronunciation && <p className="font-mono text-xs text-muted-foreground">{current.pronunciation}</p>}
          </div>

          {revealed ? (
            <div className="space-y-4 border-t border-border pt-5">
              <div className="text-center space-y-1">
                <p className="text-lg font-medium text-accent">{current.translation || "—"}</p>
                {current.definition && <p className="text-sm text-muted-foreground">{current.definition}</p>}
              </div>
              {current.examples[0] && (
                <p className="rounded-lg bg-surface-muted/60 px-3.5 py-2.5 text-center text-xs text-foreground">
                  {current.examples[0]}
                </p>
              )}

              <div className="space-y-2 pt-2">
                <p className="text-center text-xs text-muted-foreground">{t.vocabulary.review.ratePrompt}</p>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {([0, 1, 2, 3] as ReviewGrade[]).map((g) => (
                    <Button
                      key={g}
                      type="button"
                      variant={g === 0 ? "secondary" : g === 2 ? "accent" : "secondary"}
                      disabled={submitting}
                      onClick={() => grade(g)}
                      className="h-auto flex-col gap-0.5 py-2"
                    >
                      <span className="text-xs font-semibold">{t.vocabulary.review.grades[g].label}</span>
                      <span className="text-[10px] opacity-75">{t.vocabulary.review.grades[g].hint}</span>
                    </Button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex justify-center pt-4">
              <Button type="button" variant="primary" size="lg" onClick={() => setRevealed(true)}>
                <Eye /> {t.vocabulary.review.showAnswer}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
