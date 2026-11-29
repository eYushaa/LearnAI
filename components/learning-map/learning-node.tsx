"use client";

import * as React from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { Award, BookOpen, CheckCircle2, Compass, Lock, Play, RefreshCw, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/client";
import type { NodeWithState } from "@/lib/types";

export type LearningFlowNodeData = {
  node: NodeWithState;
  onSelect: (node: NodeWithState) => void;
};

export type LearningFlowNode = Node<LearningFlowNodeData, "learningNode">;

function typeIcon(type: NodeWithState["type"]) {
  switch (type) {
    case "challenge":
      return Zap;
    case "milestone":
      return Award;
    case "review":
      return RefreshCw;
    case "assessment":
      return Compass;
    default:
      return BookOpen;
  }
}

export const LearningNodeCard = React.memo(function LearningNodeCard({ data }: NodeProps<LearningFlowNode>) {
  const { t } = useI18n();
  const { node, onSelect } = data;
  const TypeIcon = typeIcon(node.type);

  const isLocked = node.status === "locked";
  const isDone = node.status === "completed";
  const isActive = node.status === "in_progress";
  const isAvailable = node.status === "available";

  return (
    <div className="relative">
      <Handle type="target" position={Position.Top} className="!size-2 !border-border !bg-surface" />
      <button
        type="button"
        onClick={() => onSelect(node)}
        className={cn(
          "group w-[236px] cursor-pointer rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-2 focus-visible:outline-ring",
          isDone && "border-success/35 bg-surface shadow-xs hover:border-success/60",
          isActive && "border-accent bg-surface shadow-md ring-2 ring-ring",
          isAvailable && "border-accent/45 bg-surface shadow-sm hover:-translate-y-0.5 hover:border-accent",
          isLocked && "border-border bg-surface-muted/75 opacity-80 hover:opacity-100",
        )}
      >
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
            <TypeIcon className="size-3" />
            {node.branchTitle}
          </span>
          <span
            className={cn(
              "rounded px-1.5 py-0.5 font-mono text-[10px] font-medium",
              isDone
                ? "bg-success-soft text-success"
                : isActive || isAvailable
                  ? "bg-accent-soft text-accent-soft-foreground"
                  : "bg-surface text-muted-foreground",
            )}
          >
            {node.difficulty}
          </span>
        </div>

        <p className="mt-2 line-clamp-2 text-[13.5px] font-semibold leading-snug text-foreground">{node.title}</p>

        <div className="mt-2.5 flex items-center justify-between text-[11px] text-muted-foreground">
          <span>
            {t.common.lessonTypes[node.lessonType]} · {node.estimatedMinutes}m
          </span>
          {isDone && (
            <span className="inline-flex items-center gap-1 font-medium text-success">
              <CheckCircle2 className="size-3.5" />
              {node.bestScore !== null ? `%${node.bestScore}` : t.common.nodeStatus.completed}
            </span>
          )}
          {isActive && (
            <span className="inline-flex items-center gap-1 font-medium text-accent">
              <Play className="size-3" />
              {t.common.nodeStatus.in_progress}
            </span>
          )}
          {isAvailable && (
            <span className="inline-flex items-center gap-1 font-medium text-accent">
              <Play className="size-3" />
              {t.common.nodeStatus.available}
            </span>
          )}
          {isLocked && <Lock className="size-3.5 text-subtle-foreground" />}
        </div>
      </button>
      <Handle type="source" position={Position.Bottom} className="!size-2 !border-border !bg-surface" />
    </div>
  );
});
