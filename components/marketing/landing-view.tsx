"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import {
  ArrowRight,
  BookMarked,
  CheckCircle2,
  Cpu,
  GitBranch,
  Languages,
  Lock,
  MessageSquare,
  Play,
  Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { useI18n } from "@/lib/i18n/client";
import { apiFetch } from "@/lib/api/client";
import { toast } from "sonner";

const FEATURE_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  tree: GitBranch,
  lessons: Sparkles,
  translator: Languages,
  tutor: MessageSquare,
  vocabulary: BookMarked,
  open: Cpu,
};

export function LandingView({
  signedIn,
  supabaseConfigured,
}: {
  signedIn: boolean;
  supabaseConfigured: boolean;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [demoLoading, setDemoLoading] = React.useState(false);

  async function enterDemo() {
    setDemoLoading(true);
    try {
      await apiFetch("/api/auth/demo", { method: "POST" });
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error(t.common.errors.generic);
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-16 sm:px-6 sm:pt-24">
        <div className="mx-auto max-w-3xl text-center">
          <Badge variant="accent" className="mb-5">
            {t.landing.badge}
          </Badge>
          <h1 className="text-balance text-4xl font-semibold tracking-tight text-foreground sm:text-5xl">
            {t.landing.heroTitle}
          </h1>
          <p className="mx-auto mt-5 max-w-2xl text-pretty text-base leading-relaxed text-muted-foreground sm:text-lg">
            {t.landing.heroSubtitle}
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {signedIn ? (
              <Button asChild size="lg" variant="accent">
                <Link href="/dashboard">
                  {t.landing.ctaDashboard}
                  <ArrowRight />
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg" variant="accent">
                  <Link href="/register">
                    {t.landing.ctaStart}
                    <ArrowRight />
                  </Link>
                </Button>
                {!supabaseConfigured && (
                  <Button type="button" size="lg" variant="secondary" loading={demoLoading} onClick={enterDemo}>
                    {t.landing.ctaDemo}
                  </Button>
                )}
                {supabaseConfigured && (
                  <Button asChild size="lg" variant="secondary">
                    <Link href="/login">{t.landing.ctaLogin}</Link>
                  </Button>
                )}
              </>
            )}
          </div>
        </div>

        {/* Minimalist Interactive Tree Preview Card */}
        <div className="mt-14 rounded-2xl border border-border bg-surface p-5 shadow-md sm:p-8">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-4">
            <span className="text-xs font-medium text-muted-foreground">{t.landing.previewLabel}</span>
            <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-success" />
                {t.common.nodeStatus.completed}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-accent" />
                {t.common.nodeStatus.available}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="size-2 rounded-full bg-border-strong" />
                {t.common.nodeStatus.locked}
              </span>
            </div>
          </div>

          <div className="grid gap-6 md:grid-cols-3">
            {/* Stage 1 */}
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                01 · {t.landing.previewNodes.stage1}
              </p>
              <div className="rounded-xl border border-success/30 bg-success-soft/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t.landing.previewNodes.n1}</span>
                  <CheckCircle2 className="size-4 shrink-0 text-success" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">A2 · 12 min</p>
              </div>
              <div className="rounded-xl border border-accent/40 bg-accent-soft/50 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t.landing.previewNodes.n2}</span>
                  <Play className="size-4 shrink-0 text-accent" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">A2 · 15 min</p>
              </div>
            </div>

            {/* Stage 2 (Branching) */}
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                02 · {t.landing.previewNodes.stage2} &amp; {t.landing.previewNodes.stage3}
              </p>
              <div className="rounded-xl border border-accent/40 bg-surface p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t.landing.previewNodes.n3}</span>
                  <Play className="size-4 shrink-0 text-accent" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">B1 · 15 min</p>
              </div>
              <div className="rounded-xl border border-border bg-surface p-3.5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-foreground">{t.landing.previewNodes.n4}</span>
                  <Lock className="size-4 shrink-0 text-subtle-foreground" />
                </div>
                <p className="mt-1 text-xs text-muted-foreground">B1 · 12 min</p>
              </div>
            </div>

            {/* Stage 3 */}
            <div className="space-y-3">
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                03 · {t.common.nodeTypes.milestone}
              </p>
              <div className="flex h-[calc(100%-24px)] flex-col justify-center rounded-xl border border-dashed border-border-strong bg-surface-muted/40 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-muted-foreground">{t.landing.previewNodes.n5}</span>
                  <Lock className="size-4 shrink-0 text-subtle-foreground" />
                </div>
                <p className="mt-1.5 text-xs text-subtle-foreground">B1 · 20 min</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t border-border bg-surface/50 py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
              {t.landing.featuresTitle}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">
              {t.landing.featuresSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.landing.features.map((feat) => {
              const Icon = FEATURE_ICONS[feat.key] ?? Sparkles;
              return (
                <Card key={feat.key} className="transition-colors hover:border-border-strong">
                  <CardContent className="pt-5">
                    <div className="mb-3 flex size-9 items-center justify-center rounded-lg border border-border bg-surface-muted text-accent">
                      <Icon className="size-4" />
                    </div>
                    <h3 className="text-[15px] font-semibold text-foreground">{feat.title}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{feat.description}</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-t border-border py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">{t.landing.howTitle}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {t.landing.steps.map((step) => (
              <div key={step.num} className="rounded-xl border border-border bg-surface p-5 shadow-xs">
                <span className="font-mono text-xs font-semibold text-accent">{step.num}</span>
                <h3 className="mt-2 text-base font-semibold text-foreground">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Open-Source REST API Explorer Banner */}
      <section aria-labelledby="open-api-heading" className="border-t border-border bg-surface/40 py-14">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2">
            <h2 id="open-api-heading" className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
              {t.landing.openApiBannerTitle}
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{t.landing.openApiBannerDesc}</p>
          </div>
          <Button asChild variant="secondary" size="lg" className="shrink-0">
            <Link href="/explore">
              {t.landing.openApiBannerCta}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t border-border bg-surface/60 py-14">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 text-center sm:px-6">
          <h2 className="text-xl font-semibold tracking-tight text-foreground sm:text-2xl">
            {t.landing.bottomTitle}
          </h2>
          <p className="max-w-xl text-sm text-muted-foreground">{t.landing.bottomSubtitle}</p>
          <div className="mt-2 flex flex-wrap justify-center gap-3">
            <Button asChild variant="accent" size="lg">
              <Link href={signedIn ? "/dashboard" : "/register"}>
                {signedIn ? t.landing.ctaDashboard : t.landing.ctaStart}
                <ArrowRight />
              </Link>
            </Button>
          </div>
        </div>
      </section>
    </div>
  );
}
