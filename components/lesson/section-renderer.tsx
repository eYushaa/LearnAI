"use client";

import * as React from "react";
import { BookPlus, Check, Lightbulb, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/client";
import { apiFetch, errorMessage } from "@/lib/api/client";
import type { LessonSection, VocabEntry } from "@/lib/types";

export function SectionRenderer({
  section,
  targetLanguage,
  nodeId,
}: {
  section: LessonSection;
  targetLanguage: string;
  nodeId: string;
}) {
  const { t } = useI18n();
  const [savedTerms, setSavedTerms] = React.useState<Set<string>>(() => new Set());
  const [savingTerm, setSavingTerm] = React.useState<string | null>(null);

  async function saveVocab(entry: VocabEntry) {
    setSavingTerm(entry.term);
    try {
      await apiFetch("/api/vocabulary", {
        method: "POST",
        json: {
          term: entry.term,
          translation: entry.translation,
          definition: entry.definition,
          partOfSpeech: entry.partOfSpeech ?? null,
          pronunciation: entry.pronunciation ?? null,
          examples: entry.example ? [entry.example] : [],
          language: targetLanguage,
          source: "lesson",
          sourceRef: nodeId,
        },
      });
      setSavedTerms((prev) => new Set(prev).add(entry.term));
      toast.success(t.common.actions.savedToNotebook);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSavingTerm(null);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>{section.heading}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {section.kind === "vocabulary" && (
          <div className="grid gap-3 sm:grid-cols-2">
            {section.items.map((item) => {
              const saved = savedTerms.has(item.term);
              return (
                <div key={item.term} className="flex flex-col justify-between gap-2.5 rounded-lg border border-border p-3.5">
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-sm font-semibold text-foreground">{item.term}</span>
                        {item.pronunciation && (
                          <span className="ml-2 font-mono text-xs text-muted-foreground">{item.pronunciation}</span>
                        )}
                      </div>
                      {item.partOfSpeech && <Badge variant="neutral">{item.partOfSpeech}</Badge>}
                    </div>
                    <p className="text-sm font-medium text-accent">{item.translation}</p>
                    <p className="text-xs text-muted-foreground">{item.definition}</p>
                    <p className="mt-1.5 rounded bg-surface-muted/70 px-2.5 py-1.5 text-xs text-foreground">
                      {item.example}
                    </p>
                    {item.exampleTranslation && (
                      <p className="text-[11px] text-muted-foreground">{item.exampleTranslation}</p>
                    )}
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant={saved ? "secondary" : "ghost"}
                    disabled={saved}
                    loading={savingTerm === item.term}
                    onClick={() => saveVocab(item)}
                    className="self-start"
                  >
                    {saved ? <Check className="text-success" /> : <BookPlus />}
                    {saved ? t.common.actions.savedToNotebook : t.common.actions.saveToNotebook}
                  </Button>
                </div>
              );
            })}
          </div>
        )}

        {section.kind === "explanation" && (
          <div className="space-y-3">
            <p className="whitespace-pre-line text-sm leading-relaxed text-foreground">{section.body}</p>
            {section.examples.length > 0 && (
              <div className="space-y-2 rounded-lg border border-border bg-surface-muted/50 p-3.5">
                <p className="text-xs font-medium text-muted-foreground">{t.lesson.examples}</p>
                {section.examples.map((ex, i) => (
                  <div key={i} className="text-sm">
                    <p className="font-medium text-foreground">{ex.text}</p>
                    {ex.translation && <p className="text-xs text-muted-foreground">{ex.translation}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {section.kind === "reading" && (
          <div className="space-y-4">
            <div className="rounded-lg border border-border bg-surface-muted/40 p-4 text-[14.5px] leading-relaxed text-foreground whitespace-pre-line">
              {section.text}
            </div>
            {section.glossary.length > 0 && (
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">{t.lesson.glossary}</p>
                <div className="flex flex-wrap gap-2">
                  {section.glossary.map((g) => (
                    <span key={g.term} className="rounded-md border border-border bg-surface px-2.5 py-1 text-xs">
                      <strong className="text-foreground">{g.term}</strong>:{" "}
                      <span className="text-muted-foreground">{g.meaning}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {section.kind === "dialogue" && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">{section.situation}</p>
            <div className="space-y-2">
              {section.lines.map((line, i) => (
                <div key={i} className="rounded-lg border border-border bg-surface-muted/40 px-3.5 py-2.5">
                  <p className="text-xs font-semibold text-accent">{line.speaker}</p>
                  <p className="mt-0.5 text-sm text-foreground">{line.text}</p>
                  {line.translation && <p className="mt-0.5 text-xs text-muted-foreground">{line.translation}</p>}
                </div>
              ))}
            </div>
          </div>
        )}

        {section.kind === "mistakes" && (
          <div className="space-y-2.5">
            {section.items.map((m, i) => (
              <div key={i} className="rounded-lg border border-border p-3.5 space-y-1.5 text-sm">
                <div className="flex items-start gap-2 text-danger">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <span className="text-[11px] font-medium uppercase">{t.lesson.mistakesWrong}: </span>
                    <span className="line-through">{m.wrong}</span>
                  </div>
                </div>
                <div className="flex items-start gap-2 text-success">
                  <Check className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <span className="text-[11px] font-medium uppercase">{t.lesson.mistakesRight}: </span>
                    <span className="font-medium text-foreground">{m.right}</span>
                  </div>
                </div>
                <p className="pl-6 text-xs text-muted-foreground">{m.why}</p>
              </div>
            ))}
          </div>
        )}

        {section.kind === "tip" && (
          <div className="flex items-start gap-3 rounded-lg border border-accent/25 bg-accent-soft/50 p-3.5 text-sm">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" />
            <p className="leading-relaxed text-foreground">{section.body}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
