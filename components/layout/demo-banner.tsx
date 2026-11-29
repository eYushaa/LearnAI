"use client";

import { Info } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

export function DemoBanner({
  aiConfigured,
  supabaseConfigured,
}: {
  aiConfigured: boolean;
  supabaseConfigured: boolean;
}) {
  const { t } = useI18n();
  if (aiConfigured && supabaseConfigured) return null;

  const details: string[] = [];
  if (!aiConfigured) details.push(t.common.demoAiMissing);
  if (!supabaseConfigured) details.push(t.common.demoDbMissing);

  return (
    <div
      role="status"
      className="border-b border-border bg-surface-muted/80 px-4 py-2 text-xs text-muted-foreground"
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1 rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-accent">
          <Info className="size-3" />
          {t.common.demoBanner}
        </span>
        <span>{details.join(" · ")}</span>
      </div>
    </div>
  );
}
