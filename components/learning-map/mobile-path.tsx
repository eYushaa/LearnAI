"use client";

import { Award, Check, Lock, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/lib/i18n/client";
import type { NodeWithState } from "@/lib/types";

const STAGE_BANNERS = [
  "bg-accent border-accent-lip text-white",
  "bg-sky border-sky-lip text-white",
  "bg-purple border-purple-lip text-white",
  "bg-gold border-gold-lip text-foreground",
];

const S_OFFSETS = ["translate-x-0", "-translate-x-8", "-translate-x-12", "-translate-x-8", "translate-x-0", "translate-x-8", "translate-x-12", "translate-x-8"];

/**
 * Duolingo-style mobile winding path grouped by colorful stage banners,
 * with circular 3D medallions and zero horizontal overflow.
 */
export function MobilePath({
  nodes,
  onSelect,
}: {
  nodes: NodeWithState[];
  onSelect: (node: NodeWithState) => void;
}) {
  const { t, locale } = useI18n();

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
    <div className="space-y-8 overflow-x-hidden pb-4">
      {stages.map((stage, idx) => {
        const bannerStyle = STAGE_BANNERS[idx % STAGE_BANNERS.length]!;
        return (
          <section key={stage.key} className="space-y-6">
            {/* Duolingo-style Unit Banner */}
            <div className={cn("rounded-2xl border-2 border-b-4 px-4 py-3.5 shadow-xs", bannerStyle)}>
              <p className="text-[11px] font-extrabold uppercase tracking-wider opacity-85">
                {locale === "tr" ? `Bölüm ${idx + 1}` : `Section ${idx + 1}`}
              </p>
              <h2 className="mt-0.5 text-base font-extrabold leading-snug">{stage.title}</h2>
            </div>

            {/* Winding S-curve vertical medallions */}
            <div className="flex flex-col items-center gap-6">
              {stage.items.map((node, itemIdx) => {
                const isLocked = node.status === "locked";
                const isDone = node.status === "completed";
                const isPlayable = node.status === "in_progress" || node.status === "available";
                const offset = S_OFFSETS[itemIdx % S_OFFSETS.length]!;

                return (
                  <div key={node.id} className={cn("flex flex-col items-center gap-2 transition-transform", offset)}>
                    <div className="relative">
                      {isPlayable && (
                        <span className="animate-bounce-gentle pointer-events-none absolute -top-7 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-xl border-2 border-border bg-surface px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-accent shadow-xs">
                          {node.status === "in_progress"
                            ? locale === "tr"
                              ? "DEVAM!"
                              : "RESUME!"
                            : locale === "tr"
                              ? "BAŞLA!"
                              : "START!"}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => onSelect(node)}
                        aria-label={node.title}
                        className={cn(
                          "flex size-[72px] cursor-pointer items-center justify-center rounded-full border-2 border-b-[6px] transition-all duration-100 active:translate-y-[3px] active:border-b-[3px]",
                          isDone && "border-gold-lip bg-gold text-white",
                          isPlayable && "animate-pulse-soft border-accent-lip bg-accent text-white",
                          isLocked && "border-border-strong bg-surface-muted text-subtle-foreground",
                        )}
                      >
                        {isDone ? (
                          <Check className="size-8 stroke-[3]" />
                        ) : isPlayable ? (
                          node.type === "milestone" || node.type === "assessment" ? (
                            <Award className="size-7" />
                          ) : (
                            <Play className="size-7 fill-white" />
                          )
                        ) : (
                          <Lock className="size-6" />
                        )}
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSelect(node)}
                      className="max-w-[200px] cursor-pointer text-center"
                    >
                      <p className="text-xs font-extrabold text-foreground leading-tight">{node.title}</p>
                      <div className="mt-1 flex items-center justify-center gap-1">
                        <Badge variant={isDone ? "warning" : isPlayable ? "accent" : "neutral"}>
                          {node.difficulty}
                        </Badge>
                        <span className="text-[10px] font-bold text-muted-foreground">
                          {t.common.lessonTypes[node.lessonType]}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
