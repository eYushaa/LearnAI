"use client";

import * as React from "react";
import Link from "next/link";
import {
  ArrowRight,
  BookMarked,
  Check,
  Cpu,
  GitBranch,
  Languages,
  Lock,
  MessageSquare,
  Play,
  Sparkles,
  Star,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Mascot } from "@/components/ui/mascot";
import { useI18n } from "@/lib/i18n/client";
import { apiFetch } from "@/lib/api/client";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

const FEATURE_META: Record<
  string,
  { icon: React.ComponentType<{ className?: string }>; bg: string; fg: string }
> = {
  tree: { icon: GitBranch, bg: "bg-accent-soft", fg: "text-accent-soft-foreground" },
  lessons: { icon: Sparkles, bg: "bg-gold-soft", fg: "text-flame" },
  translator: { icon: Languages, bg: "bg-sky-soft", fg: "text-sky" },
  tutor: { icon: MessageSquare, bg: "bg-purple-soft", fg: "text-purple" },
  vocabulary: { icon: BookMarked, bg: "bg-warning-soft", fg: "text-flame" },
  open: { icon: Cpu, bg: "bg-danger-soft", fg: "text-danger" },
};

export function LandingView({
  signedIn,
  supabaseConfigured,
}: {
  signedIn: boolean;
  supabaseConfigured: boolean;
}) {
  const { t, locale } = useI18n();
  const [demoLoading, setDemoLoading] = React.useState(false);

  async function enterDemo() {
    setDemoLoading(true);
    try {
      await apiFetch("/api/auth/demo", { method: "POST" });
      window.location.assign("/dashboard");
    } catch {
      toast.error(t.common.errors.generic);
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div>
      {/* Hero */}
      <section className="mx-auto max-w-6xl px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
        <div className="mx-auto grid max-w-5xl items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-6 text-center lg:text-left">
            <Badge variant="accent" className="text-xs">
              {t.landing.badge}
            </Badge>
            <h1 className="text-balance text-4xl font-extrabold tracking-tight text-foreground sm:text-5xl leading-[1.12]">
              {t.landing.heroTitle}
            </h1>
            <p className="mx-auto max-w-xl text-pretty text-base font-medium leading-relaxed text-muted-foreground sm:text-lg lg:mx-0">
              {t.landing.heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1 lg:justify-start">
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

          {/* Mascot + Duolingo-style Mini Winding Path Preview */}
          <div className="rounded-3xl border-2 border-border bg-surface p-6 shadow-md">
            <div className="mb-5 flex items-center justify-between gap-3 border-b-2 border-border pb-4">
              <div className="flex items-center gap-3">
                <Mascot size={52} mood="happy" />
                <div className="text-left">
                  <p className="text-xs font-extrabold uppercase tracking-wider text-accent">
                    {t.landing.previewNodes.stage2}
                  </p>
                  <p className="text-sm font-extrabold text-foreground">{t.landing.previewLabel.split("·")[1]?.trim() || t.landing.previewLabel}</p>
                </div>
              </div>
              <Badge variant="warning">A2 → B2</Badge>
            </div>

            {/* Winding circular 3D medallions */}
            <div className="flex flex-col items-center gap-4 py-2">
              {/* Node 1: Completed (Bee Gold) */}
              <div className="flex items-center gap-4 self-start pl-4 sm:pl-8">
                <div className="flex size-16 items-center justify-center rounded-full border-2 border-gold-lip border-b-[6px] bg-gold text-white shadow-sm">
                  <Check className="size-7 stroke-[3]" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-foreground">{t.landing.previewNodes.n1}</p>
                  <p className="text-xs font-bold text-accent-soft-foreground">100% · A2</p>
                </div>
              </div>

              {/* Node 2: Active (Feather Green + bouncing START bubble) */}
              <div className="relative flex items-center gap-4 self-end pr-4 sm:pr-8">
                <div className="text-right">
                  <p className="text-sm font-extrabold text-foreground">{t.landing.previewNodes.n2}</p>
                  <p className="text-xs font-bold text-muted-foreground">A2 · 15 min</p>
                </div>
                <div className="relative">
                  <span className="animate-bounce-gentle absolute -top-8 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-xl border-2 border-border bg-surface px-2.5 py-0.5 text-[11px] font-extrabold uppercase tracking-wider text-accent shadow-xs">
                    {locale === "tr" ? "BAŞLA!" : "START!"}
                  </span>
                  <div className="animate-pulse-soft flex size-16 items-center justify-center rounded-full border-2 border-accent-lip border-b-[6px] bg-accent text-white">
                    <Play className="size-7 fill-white" />
                  </div>
                </div>
              </div>

              {/* Node 3: Available Branch (Sky Blue) */}
              <div className="flex items-center gap-4 self-center">
                <div className="flex size-15 items-center justify-center rounded-full border-2 border-sky-lip border-b-[6px] bg-sky text-white">
                  <Star className="size-6 fill-white" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-foreground">{t.landing.previewNodes.n3}</p>
                  <p className="text-xs font-bold text-sky">B1 · 15 min</p>
                </div>
              </div>

              {/* Node 4: Locked Milestone */}
              <div className="flex items-center gap-4 self-start pl-6 sm:pl-10 opacity-75">
                <div className="flex size-14 items-center justify-center rounded-full border-2 border-border-strong border-b-[5px] bg-surface-muted text-subtle-foreground">
                  <Lock className="size-5" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-muted-foreground">{t.landing.previewNodes.n5}</p>
                  <p className="text-xs font-bold text-subtle-foreground">{t.common.nodeTypes.milestone}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="border-t-2 border-border bg-surface py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl space-y-2">
            <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
              {t.landing.featuresTitle}
            </h2>
            <p className="text-sm font-medium leading-relaxed text-muted-foreground sm:text-base">
              {t.landing.featuresSubtitle}
            </p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {t.landing.features.map((feat) => {
              const meta = FEATURE_META[feat.key] ?? FEATURE_META.lessons!;
              const Icon = meta.icon;
              return (
                <Card key={feat.key} className="transition-transform duration-150 hover:-translate-y-0.5">
                  <CardContent className="pt-5">
                    <div className={cn("mb-3.5 flex size-11 items-center justify-center rounded-2xl", meta.bg, meta.fg)}>
                      <Icon className="size-5" />
                    </div>
                    <h3 className="text-base font-extrabold text-foreground">{feat.title}</h3>
                    <p className="mt-1.5 text-sm font-medium leading-relaxed text-muted-foreground">
                      {feat.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section id="how-it-works" className="border-t-2 border-border py-16 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">{t.landing.howTitle}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {t.landing.steps.map((step, i) => {
              const badgeColor =
                i === 0 ? "bg-accent text-white" : i === 1 ? "bg-sky text-white" : "bg-purple text-white";
              return (
                <div key={step.num} className="rounded-2xl border-2 border-border bg-surface p-6 shadow-xs">
                  <span
                    className={cn(
                      "inline-flex size-9 items-center justify-center rounded-xl font-mono text-sm font-extrabold",
                      badgeColor,
                    )}
                  >
                    {step.num}
                  </span>
                  <h3 className="mt-3 text-base font-extrabold text-foreground">{step.title}</h3>
                  <p className="mt-1.5 text-sm font-medium leading-relaxed text-muted-foreground">{step.description}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Open-Source REST API Explorer Banner */}
      <section aria-labelledby="open-api-heading" className="border-t-2 border-border bg-sky-soft/45 py-14">
        <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:px-6 md:flex-row md:items-center">
          <div className="max-w-2xl space-y-2">
            <h2 id="open-api-heading" className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {t.landing.openApiBannerTitle}
            </h2>
            <p className="text-sm font-medium leading-relaxed text-muted-foreground">{t.landing.openApiBannerDesc}</p>
          </div>
          <Button asChild variant="primary" size="lg" className="shrink-0">
            <Link href="/explore">
              {t.landing.openApiBannerCta}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      {/* Bottom CTA */}
      <section className="border-t-2 border-border bg-surface py-16">
        <div className="mx-auto flex max-w-4xl flex-col items-center gap-4 px-4 text-center sm:px-6">
          <Mascot size={64} mood="celebrate" />
          <h2 className="text-2xl font-extrabold tracking-tight text-foreground sm:text-3xl">
            {t.landing.bottomTitle}
          </h2>
          <p className="max-w-xl text-sm font-medium text-muted-foreground">{t.landing.bottomSubtitle}</p>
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
