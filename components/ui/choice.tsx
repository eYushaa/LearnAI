"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Tactile 3D toggleable pill used for multi-select choices. */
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
        "inline-flex cursor-pointer items-center gap-2 rounded-2xl border-2 border-b-4 px-3.5 py-2 text-sm font-bold transition-all duration-100 active:translate-y-[2px] active:border-b-2 [&_svg]:size-4",
        selected
          ? "border-sky bg-sky-soft text-sky-soft-foreground"
          : "border-border bg-surface text-foreground hover:bg-surface-muted",
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
}

/** Tactile 3D single-select card option. */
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
        "flex w-full cursor-pointer flex-col items-start gap-0.5 rounded-2xl border-2 border-b-4 p-3.5 text-left transition-all duration-100 active:translate-y-[2px] active:border-b-2",
        selected
          ? "border-sky bg-sky-soft"
          : "border-border bg-surface hover:bg-surface-muted",
        className,
      )}
    >
      <span className={cn("text-sm font-extrabold", selected ? "text-sky-soft-foreground" : "text-foreground")}>
        {title}
      </span>
      {description && <span className="text-xs font-medium text-muted-foreground">{description}</span>}
    </button>
  );
}
