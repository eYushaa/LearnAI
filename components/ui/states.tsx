import * as React from "react";
import { AlertCircle, RotateCw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./button";

export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("animate-pulse rounded-2xl bg-surface-muted", className)} {...props} />;
}

/** Duolingo-style chunky rounded progress bar with an inner highlight strip. */
export function Progress({ value, className, label }: { value: number; className?: string; label?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
      className={cn("h-3.5 w-full overflow-hidden rounded-full bg-surface-muted border border-border/60", className)}
    >
      <div
        className="relative h-full rounded-full bg-accent transition-[width] duration-500 ease-out"
        style={{ width: `${v}%` }}
      >
        {v > 6 && <span className="absolute inset-x-2 top-1 h-1 rounded-full bg-white/30" aria-hidden />}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-3 px-6 py-12 text-center", className)}>
      {Icon && (
        <div className="flex size-12 items-center justify-center rounded-2xl border-2 border-border bg-surface-muted text-sky shadow-xs">
          <Icon className="size-6" aria-hidden />
        </div>
      )}
      <div className="space-y-1">
        <p className="text-base font-extrabold text-foreground">{title}</p>
        {description && <p className="mx-auto max-w-sm text-sm font-medium text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function ErrorState({
  title,
  description,
  onRetry,
  retryLabel = "Retry",
  className,
}: {
  title: string;
  description?: string;
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-start gap-3 rounded-2xl border-2 border-danger/35 bg-danger-soft p-4 sm:flex-row sm:items-center",
        className,
      )}
    >
      <AlertCircle className="size-5 shrink-0 text-danger" aria-hidden />
      <div className="flex-1 space-y-0.5">
        <p className="text-sm font-extrabold text-foreground">{title}</p>
        {description && <p className="text-sm font-medium text-muted-foreground">{description}</p>}
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          <RotateCw /> {retryLabel}
        </Button>
      )}
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between", className)}>
      <div className="space-y-1">
        <h1 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-[30px]">{title}</h1>
        {description && <p className="text-sm font-medium text-muted-foreground sm:text-[15px]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
