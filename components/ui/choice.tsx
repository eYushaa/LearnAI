"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Toggleable pill used for multi-select choices (goals, interests, preferences). */
export function ChoiceChip({
  selected,
  onToggle,
  children,
  className,
  icon,
}: {
  selected: boolean;
  onToggle: () => void;
  children: React.ReactNode;
  className?: string;
  icon?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onToggle}
      className={cn(
        "inline-flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm transition-all duration-150 [&_svg]:size-4",
        selected
          ? "border-accent bg-accent-soft text-accent-soft-foreground shadow-xs"
          : "border-border bg-surface text-foreground hover:border-border-strong hover:bg-surface-muted",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Single-select card option. */
export function OptionCard({
  selected,
  onSelect,
  title,
  description,
  className,
}: {
  selected: boolean;
  onSelect: () => void;
  title: string;
  description?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-lg border p-3 text-left transition-all duration-150",
        selected
          ? "border-accent bg-accent-soft shadow-xs"
          : "border-border bg-surface hover:border-border-strong hover:bg-surface-muted",
        className,
      )}
    >
      <span className={cn("text-sm font-medium", selected ? "text-accent-soft-foreground" : "text-foreground")}>{title}</span>
      {description && <span className="text-xs text-muted-foreground">{description}</span>}
    </button>
  );
}
