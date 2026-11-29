"use client";

import { useI18n } from "@/lib/i18n/client";
import { cn } from "@/lib/utils";

/** Compact TR / EN language switcher available across public and app layouts. */
export function LocaleSwitcher({ className }: { className?: string }) {
  const { locale, setLocale, t } = useI18n();

  return (
    <div
      role="group"
      aria-label={t.common.nav.language}
      className={cn(
        "inline-flex h-8 items-center rounded-md border border-border bg-surface-muted p-0.5 text-xs font-medium",
        className,
      )}
    >
      {(["tr", "en"] as const).map((code) => {
        const active = locale === code;
        return (
          <button
            key={code}
            type="button"
            onClick={() => {
              if (!active) setLocale(code);
            }}
            aria-pressed={active}
            className={cn(
              "cursor-pointer rounded-[5px] px-2 py-1 uppercase transition-colors",
              active ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {code}
          </button>
        );
      })}
    </div>
  );
}
