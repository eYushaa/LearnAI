"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { CheckCircle2, GitBranch, Lock, Play, RefreshCw, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress, EmptyState, Skeleton } from "@/components/ui/states";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { languageName } from "@/lib/languages";
import { formatMinutes } from "@/lib/utils";
import { MobilePath } from "./mobile-path";
import { UpdatePathDialog } from "./update-path-dialog";
import type {
  CurriculumVersion,
  LearningPath,
  LearningPreferences,
  NodeWithState,
  PathProgressSummary,
} from "@/lib/types";

const TreeCanvas = dynamic(() => import("./tree-canvas").then((m) => m.TreeCanvas), {
  ssr: false,
  loading: () => <Skeleton className="h-[620px] w-full rounded-xl" />,
});

export function PathView({
  initialPath,
  initialNodes,
  initialSummary,
  initialVersions,
  preferences,
}: {
  initialPath: LearningPath | null;
  initialNodes: NodeWithState[];
  initialSummary: PathProgressSummary | null;
  initialVersions: Omit<CurriculumVersion, "snapshot">[];
  preferences: LearningPreferences | null;
}) {
  const { t, locale } = useI18n();
  const [path, setPath] = React.useState(initialPath);
  const [nodes, setNodes] = React.useState(initialNodes);
  const [summary, setSummary] = React.useState(initialSummary);
  const [selected, setSelected] = React.useState<NodeWithState | null>(null);
  const [updateOpen, setUpdateOpen] = React.useState(false);

  if (!path || !summary) {
    return (
      <Card>
        <EmptyState
          icon={GitBranch}
          title={t.path.emptyTitle}
          description={t.path.emptyDesc}
          action={
            <Button asChild variant="accent">
              <Link href="/onboarding">
                <Sparkles /> {t.path.startOnboarding}
              </Link>
            </Button>
          }
        />
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      {/* Duolingo-style Learning Map Header */}
      <Card className="overflow-hidden">
        <div className="h-2 w-full bg-accent" />
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="accent">{languageName(path.targetLanguage, locale)}</Badge>
                <Badge variant="outline">
                  {summary.currentLevel} → {path.targetLevel}
                </Badge>
                <Badge variant="neutral">{fmt(t.path.stats.version, { v: path.currentVersion })}</Badge>
                <Badge variant="neutral">{t.common.source[path.source]}</Badge>
              </div>
              <h1 className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">{path.title}</h1>
              <p className="text-sm font-medium text-muted-foreground">{path.description}</p>
            </div>

            <Button type="button" variant="secondary" size="sm" className="shrink-0" onClick={() => setUpdateOpen(true)}>
              <RefreshCw className="size-3.5" />
              {t.path.updatePath}
            </Button>
          </div>

          <div className="grid grid-cols-2 gap-3 border-t-2 border-border pt-4 sm:grid-cols-4">
            <div className="rounded-xl bg-surface-muted/60 px-3 py-2">
              <p className="text-[11px] font-bold text-muted-foreground">{t.path.stats.progress}</p>
              <p className="text-base font-extrabold text-accent-soft-foreground">%{summary.percent}</p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 px-3 py-2">
              <p className="text-[11px] font-bold text-muted-foreground">{t.path.stats.level}</p>
              <p className="text-base font-extrabold text-sky">{summary.currentLevel}</p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 px-3 py-2">
              <p className="text-[11px] font-bold text-muted-foreground">{t.path.stats.completed}</p>
              <p className="text-base font-extrabold text-foreground">
                {summary.completedNodes} / {summary.totalNodes}
              </p>
            </div>
            <div className="rounded-xl bg-surface-muted/60 px-3 py-2">
              <p className="text-[11px] font-bold text-muted-foreground">{t.path.stats.remaining}</p>
              <p className="text-base font-extrabold text-foreground">
                {formatMinutes(summary.remainingMinutes, locale)}
              </p>
            </div>
          </div>

          <Progress value={summary.percent} label={path.title} />

          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs font-bold text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-gold" />
              {t.path.legend.completed}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-accent" />
              {t.path.legend.available} / {t.path.legend.in_progress}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-3 rounded-full bg-border-strong" />
              {t.path.legend.locked}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Desktop React Flow Tree */}
      <div className="hidden md:block">
        <TreeCanvas nodes={nodes} onSelect={setSelected} />
      </div>

      {/* Mobile Vertical Learning Path */}
      <div className="md:hidden">
        <MobilePath nodes={nodes} onSelect={setSelected} />
      </div>

      {/* Version History */}
      {initialVersions.length > 1 && (
        <div className="rounded-xl border border-border bg-surface p-4">
          <p className="mb-2 text-xs font-medium text-muted-foreground">{t.path.versionsLabel}</p>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {initialVersions.slice(0, 4).map((v) => (
              <li key={v.id} className="flex items-center gap-2">
                <Badge variant="neutral">v{v.version}</Badge>
                <span className="truncate">{v.reason}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Node Inspection / Launch Dialog */}
      <Dialog open={Boolean(selected)} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent closeLabel={t.common.actions.close}>
          {selected && (
            <>
              <DialogHeader>
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <Badge variant="outline">{selected.stageTitle}</Badge>
                  <Badge variant="accent">{selected.difficulty}</Badge>
                  <Badge variant="neutral">{t.common.lessonTypes[selected.lessonType]}</Badge>
                </div>
                <DialogTitle>{selected.title}</DialogTitle>
                <DialogDescription>{selected.description}</DialogDescription>
              </DialogHeader>

              <div className="space-y-4">
                {selected.status === "locked" && (
                  <div className="rounded-lg border border-border bg-surface-muted/70 p-3.5 text-sm">
                    <div className="flex items-center gap-2 font-medium text-foreground">
                      <Lock className="size-4 text-muted-foreground" />
                      {t.path.nodeDialog.lockedBanner}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">{t.path.nodeDialog.prerequisitesHint}</p>
                    <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-foreground">
                      {selected.missingPrerequisites.map((p) => (
                        <li key={p}>{p}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.objectives.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-muted-foreground">{t.path.nodeDialog.objectives}</p>
                    <ul className="space-y-1.5 text-sm">
                      {selected.objectives.map((obj) => (
                        <li key={obj} className="flex items-start gap-2">
                          <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-accent" />
                          <span>{obj}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selected.bestScore !== null && selected.attempts > 0 && (
                  <div className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Badge variant="success">{fmt(t.path.nodeDialog.bestScore, { score: selected.bestScore })}</Badge>
                    <span>{fmt(t.path.nodeDialog.attempts, { n: selected.attempts })}</span>
                  </div>
                )}
              </div>

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setSelected(null)}>
                  {t.common.actions.close}
                </Button>
                {selected.status !== "locked" && (
                  <Button asChild variant="accent">
                    <Link href={`/lessons/${selected.id}`}>
                      <Play />
                      {selected.status === "completed"
                        ? t.path.nodeDialog.reviewLesson
                        : selected.status === "in_progress"
                          ? t.path.nodeDialog.continueLesson
                          : t.path.nodeDialog.openLesson}
                    </Link>
                  </Button>
                )}
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <UpdatePathDialog
        open={updateOpen}
        onOpenChange={setUpdateOpen}
        preferences={preferences}
        onUpdated={(payload) => {
          setPath(payload.path);
          setNodes(payload.nodes);
          setSummary(payload.summary);
        }}
      />
    </div>
  );
}
