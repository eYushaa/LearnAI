"use client";

import { CheckCircle2, Lock, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/client";
import type { NodeWithState } from "@/lib/types";

/**
 * Dedicated mobile vertical learning path grouped by stage so small screens
 * never suffer from horizontal overflow or cramped zoomed-out diagrams.
 */
export function MobilePath({
  nodes,
  onSelect,
}: {
  nodes: NodeWithState[];
  onSelect: (node: NodeWithState) => void;
}) {
  const { t } = useI18n();

  const stages = [];
  const seen = new Map<string, { key: string; title: string; items: NodeWithState[] }>();
  for (const n of nodes) {
    let group = seen.get(n.stageKey);
    if (!group) {
      group = { key: n.stageKey, title: n.stageTitle, items: [] };
      seen.set(n.stageKey, group);
      stages.push(group);
    }
    group.items.push(n);
  }

  return (
    <div className="space-y-6">
      {stages.map((stage, idx) => (
        <section key={stage.key} className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex size-6 items-center justify-center rounded-full border border-border bg-surface font-mono text-xs font-semibold text-accent">
              {idx + 1}
            </span>
            <h2 className="text-sm font-semibold text-foreground">{stage.title}</h2>
          </div>

          <div className="relative space-y-2.5 border-l border-border pl-4 ml-3">
            {stage.items.map((node) => {
              const isLocked = node.status === "locked";
              const isDone = node.status === "completed";
              const isActive = node.status === "in_progress" || node.status === "available";
              return (
                <button
                  key={node.id}
                  type="button"
                  onClick={() => onSelect(node)}
                  className={cn(
                    "relative flex w-full cursor-pointer flex-col gap-1.5 rounded-xl border p-3.5 text-left transition-colors",
                    isDone && "border-success/35 bg-surface",
                    isActive && "border-accent/50 bg-surface shadow-xs",
                    isLocked && "border-border bg-surface-muted/60 opacity-80",
                  )}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{node.branchTitle}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={isDone ? "success" : isActive ? "accent" : "neutral"}>{node.difficulty}</Badge>
                      {isDone && <CheckCircle2 className="size-4 text-success" />}
                      {isActive && <Play className="size-3.5 text-accent" />}
                      {isLocked && <Lock className="size-3.5 text-subtle-foreground" />}
                    </div>
                  </div>
                  <p className="text-sm font-semibold text-foreground">{node.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {t.common.lessonTypes[node.lessonType]} · {node.estimatedMinutes}m · {t.common.nodeStatus[node.status]}
                  </p>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
