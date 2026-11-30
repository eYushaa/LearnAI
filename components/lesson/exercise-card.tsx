"use client";

import * as React from "react";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Textarea } from "@/components/ui/input";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import type { ExerciseAnswerInput, PublicExercise } from "@/lib/types";

export function ExerciseCard({
  exercise,
  index,
  total,
  value,
  onChange,
}: {
  exercise: PublicExercise;
  index: number;
  total: number;
  value: ExerciseAnswerInput | undefined;
  onChange: (next: ExerciseAnswerInput) => void;
}) {
  const { t } = useI18n();
  const [selectedLeft, setSelectedLeft] = React.useState<string | null>(null);

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {fmt(t.lesson.exerciseOf, { current: index + 1, total })}
          </span>
          <div className="flex items-center gap-1.5">
            <Badge variant="neutral">{t.common.skills[exercise.skill]}</Badge>
            <Badge variant="accent">{t.lesson.typeLabels[exercise.type]}</Badge>
          </div>
        </div>
        <CardTitle className="pt-1 text-base leading-snug">{exercise.prompt}</CardTitle>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Multiple Choice */}
        {exercise.type === "multiple_choice" && (
          <div className="grid gap-2.5">
            {exercise.options.map((opt, idx) => {
              const selected = value?.type === "multiple_choice" && value.choice === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => onChange({ exerciseId: exercise.id, type: "multiple_choice", choice: opt })}
                  className={cn(
                    "flex cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-4 px-4 py-3 text-left text-sm font-bold transition-all duration-100 active:translate-y-[2px] active:border-b-2",
                    selected
                      ? "border-sky bg-sky-soft text-sky-soft-foreground"
                      : "border-border bg-surface hover:bg-surface-muted",
                  )}
                >
                  <span
                    className={cn(
                      "flex size-6 shrink-0 items-center justify-center rounded-lg border-2 text-xs font-extrabold",
                      selected ? "border-sky bg-sky text-white" : "border-border text-muted-foreground",
                    )}
                  >
                    {idx + 1}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Fill in the blank */}
        {exercise.type === "fill_blank" && (
          <div className="space-y-2.5">
            <p className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3 text-sm text-foreground">
              {exercise.sentence}
            </p>
            {exercise.hint && (
              <p className="text-xs text-muted-foreground">
                ({exercise.hint})
              </p>
            )}
            <Input
              value={value?.type === "fill_blank" ? value.text : ""}
              onChange={(e) => onChange({ exerciseId: exercise.id, type: "fill_blank", text: e.target.value })}
              placeholder={t.lesson.fillBlankPlaceholder}
            />
          </div>
        )}

        {/* Ordering */}
        {exercise.type === "ordering" && (() => {
          const picked = value?.type === "ordering" ? value.tokens : [];
          // Track consumed token indices rather than strings so duplicate words work.
          const remaining = exercise.tokens.slice();
          for (const p of picked) {
            const idx = remaining.indexOf(p);
            if (idx !== -1) remaining.splice(idx, 1);
          }
          return (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{t.lesson.orderingHint}</p>
              <div className="min-h-[56px] rounded-2xl border-2 border-dashed border-border-strong bg-surface-muted/40 p-3 flex flex-wrap gap-2">
                {picked.map((tok, i) => (
                  <button
                    key={`${tok}-${i}`}
                    type="button"
                    onClick={() => {
                      const next = picked.slice();
                      next.splice(i, 1);
                      onChange({ exerciseId: exercise.id, type: "ordering", tokens: next });
                    }}
                    className="cursor-pointer rounded-xl border-2 border-sky border-b-4 bg-sky-soft px-3 py-1.5 text-sm font-extrabold text-sky-soft-foreground active:translate-y-[2px] active:border-b-2"
                  >
                    {tok}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {remaining.map((tok, i) => (
                  <button
                    key={`${tok}-rem-${i}`}
                    type="button"
                    onClick={() => onChange({ exerciseId: exercise.id, type: "ordering", tokens: [...picked, tok] })}
                    className="cursor-pointer rounded-xl border-2 border-border border-b-4 bg-surface px-3 py-1.5 text-sm font-bold text-foreground hover:bg-surface-muted active:translate-y-[2px] active:border-b-2"
                  >
                    {tok}
                  </button>
                ))}
                {picked.length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onChange({ exerciseId: exercise.id, type: "ordering", tokens: [] })}
                  >
                    <RotateCcw className="size-3.5" /> {t.lesson.orderingReset}
                  </Button>
                )}
              </div>
            </div>
          );
        })()}

        {/* Matching */}
        {exercise.type === "matching" && (() => {
          const pairs = value?.type === "matching" ? value.pairs : [];
          const matchedLeft = new Map(pairs.map((p) => [p.left, p.right]));
          const matchedRight = new Set(pairs.map((p) => p.right));

          return (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">{t.lesson.matchingHint}</p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  {exercise.left.map((item) => {
                    const pairedWith = matchedLeft.get(item);
                    const isSel = selectedLeft === item;
                    return (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          if (pairedWith) {
                            onChange({
                              exerciseId: exercise.id,
                              type: "matching",
                              pairs: pairs.filter((p) => p.left !== item),
                            });
                            return;
                          }
                          setSelectedLeft(isSel ? null : item);
                        }}
                        className={cn(
                          "flex w-full cursor-pointer items-center justify-between rounded-lg border px-3 py-2 text-left text-sm transition-colors",
                          pairedWith
                            ? "border-success/35 bg-success-soft/50 text-foreground"
                            : isSel
                              ? "border-accent bg-accent-soft text-accent-soft-foreground"
                              : "border-border bg-surface hover:bg-surface-muted",
                        )}
                      >
                        <span className="font-medium">{item}</span>
                        {pairedWith && <span className="text-xs text-muted-foreground">→ {pairedWith}</span>}
                      </button>
                    );
                  })}
                </div>
                <div className="space-y-1.5">
                  {exercise.right.map((r) => {
                    const used = matchedRight.has(r);
                    return (
                      <button
                        key={r}
                        type="button"
                        disabled={used || !selectedLeft}
                        onClick={() => {
                          if (!selectedLeft) return;
                          const nextPairs = [...pairs.filter((p) => p.left !== selectedLeft), { left: selectedLeft, right: r }];
                          onChange({ exerciseId: exercise.id, type: "matching", pairs: nextPairs });
                          setSelectedLeft(null);
                        }}
                        className={cn(
                          "w-full cursor-pointer rounded-lg border px-3 py-2 text-left text-sm transition-colors disabled:cursor-default disabled:opacity-45",
                          used ? "border-border bg-surface-muted" : "border-border bg-surface hover:border-accent",
                        )}
                      >
                        {r}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })()}

        {/* Translation */}
        {exercise.type === "translation" && (
          <div className="space-y-2.5">
            <div className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3 text-sm font-medium text-foreground">
              {exercise.source}
            </div>
            <Textarea
              value={value?.type === "translation" ? value.text : ""}
              onChange={(e) => onChange({ exerciseId: exercise.id, type: "translation", text: e.target.value })}
              placeholder={t.lesson.answerPlaceholder}
              className="min-h-[84px]"
            />
          </div>
        )}

        {/* Open response */}
        {exercise.type === "open_response" && (
          <div className="space-y-2.5">
            {exercise.context && (
              <div className="rounded-lg border border-border bg-surface-muted/50 px-3.5 py-2.5 text-xs text-muted-foreground">
                {exercise.context}
              </div>
            )}
            <Textarea
              value={value?.type === "open_response" ? value.text : ""}
              onChange={(e) => onChange({ exerciseId: exercise.id, type: "open_response", text: e.target.value })}
              placeholder={t.lesson.answerPlaceholder}
              className="min-h-[100px]"
            />
            <p className="text-xs text-muted-foreground">{fmt(t.lesson.minWordsHint, { n: exercise.minWords })}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
