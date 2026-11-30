"use client";

import * as React from "react";
import { Handle, Position, type NodeProps, type Node } from "@xyflow/react";
import { Award, BookOpen, Check, Compass, Lock, Play, RefreshCw, Zap } from "lucide-react";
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
  const { t, locale } = useI18n();
  const { node, onSelect } = data;
  const TypeIcon = typeIcon(node.type);

  const isLocked = node.status === "locked";
  const isDone = node.status === "completed";
  const isActive = node.status === "in_progress";
  const isAvailable = node.status === "available";
  const isPlayable = isActive || isAvailable;

  return (
    <div className="relative pt-2">
      <Handle type="target" position={Position.Top} className="!size-2.5 !border-2 !border-border !bg-surface" />

      {isPlayable && (
        <span className="animate-bounce-gentle pointer-events-none absolute -top-5 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border-2 border-border bg-surface px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-accent shadow-xs">
          {isActive
            ? locale === "tr"
              ? "DEVAM ET!"
              : "CONTINUE!"
            : locale === "tr"
              ? "BAŞLA!"
              : "START!"}
        </span>
      )}

      <button
        type="button"
        onClick={() => onSelect(node)}
        className={cn(
          "group flex w-[248px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-b-4 p-3 text-left transition-all duration-100 active:translate-y-[2px] active:border-b-2 focus-visible:outline-2 focus-visible:outline-sky",
          isDone && "border-gold-lip bg-surface hover:bg-gold-soft/30",
          isPlayable && "border-accent-lip bg-surface ring-4 ring-accent/15 hover:bg-accent-soft/20",
          isLocked && "border-border bg-surface-muted/85 opacity-80 hover:opacity-100",
        )}
      >
        {/* Circular 3D Duolingo Medallion */}
        <div
          className={cn(
            "relative flex size-12 shrink-0 items-center justify-center rounded-full border-2 border-b-4 transition-transform group-hover:scale-105",
            isDone && "border-gold-lip bg-gold text-white",
            isPlayable && "animate-pulse-soft border-accent-lip bg-accent text-white",
            isLocked && "border-border-strong bg-surface text-subtle-foreground",
          )}
        >
          {isDone ? (
            <Check className="size-6 stroke-[3]" />
          ) : isPlayable ? (
            <Play className="size-5 fill-white" />
          ) : (
            <Lock className="size-4" />
          )}
        </div>

        {/* Unit details */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1 text-[10.5px]">
            <span className="inline-flex items-center gap-1 truncate font-bold text-muted-foreground">
              <TypeIcon className="size-3 shrink-0" />
              <span className="truncate">{node.branchTitle}</span>
            </span>
            <span
              className={cn(
                "shrink-0 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-extrabold",
                isDone
                  ? "bg-gold-soft text-flame"
                  : isPlayable
                    ? "bg-accent-soft text-accent-soft-foreground"
                    : "bg-surface text-muted-foreground",
              )}
            >
              {node.difficulty}
            </span>
          </div>

          <p className="mt-1 line-clamp-2 text-[13px] font-extrabold leading-snug text-foreground">{node.title}</p>

          <p className="mt-1 text-[11px] font-bold text-muted-foreground">
            {isDone && node.bestScore !== null ? (
              <span className="text-accent-soft-foreground">%{node.bestScore} · </span>
            ) : null}
            {t.common.lessonTypes[node.lessonType]} · {node.estimatedMinutes}m
          </p>
        </div>
      </button>
      <Handle type="source" position={Position.Bottom} className="!size-2.5 !border-2 !border-border !bg-surface" />
    </div>
  );
});
