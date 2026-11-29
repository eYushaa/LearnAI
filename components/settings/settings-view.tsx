"use client";

import * as React from "react";
import Link from "next/link";
import { useTheme } from "next-themes";
import { Cpu, GitBranch, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/ui/states";
import { LocaleSwitcher } from "@/components/layout/locale-switcher";
import { useI18n } from "@/lib/i18n/client";

export function SettingsView({
  ai,
  supabaseConfigured,
  libreTranslateConfigured,
}: {
  ai: { configured: boolean; host: string | null; model: string | null };
  supabaseConfigured: boolean;
  libreTranslateConfigured: boolean;
}) {
  const { t } = useI18n();
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t.settings.settingsTitle} description={t.settings.settingsSubtitle} />

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.appearanceCard}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm font-medium text-foreground">{t.settings.languageLabel}</span>
            <LocaleSwitcher />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <span className="text-sm font-medium text-foreground">{t.settings.themeLabel}</span>
            <div className="flex gap-1.5">
              {(["light", "dark", "system"] as const).map((mode) => (
                <Button
                  key={mode}
                  type="button"
                  size="sm"
                  variant={mounted && theme === mode ? "primary" : "secondary"}
                  onClick={() => setTheme(mode)}
                >
                  {t.common.nav[mode]}
                </Button>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <Cpu className="size-4 text-accent" />
              {t.settings.aiStatusCard}
            </CardTitle>
            <Badge variant={ai.configured ? "success" : "warning"}>
              {ai.configured ? t.settings.aiConnected : t.settings.aiDemoMode}
            </Badge>
          </div>
          <CardDescription>{t.settings.aiEnvHint}</CardDescription>
        </CardHeader>
        {ai.configured && (
          <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t.settings.aiProviderHost}</p>
              <p className="mt-0.5 font-mono text-xs text-foreground">{ai.host ?? "—"}</p>
            </div>
            <div className="rounded-lg border border-border bg-surface-muted/40 p-3">
              <p className="text-xs text-muted-foreground">{t.settings.aiModel}</p>
              <p className="mt-0.5 font-mono text-xs text-foreground">{ai.model ?? "—"}</p>
            </div>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.servicesCard}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span>{t.settings.supabaseLabel}</span>
            <Badge variant={supabaseConfigured ? "success" : "neutral"}>
              {supabaseConfigured ? t.settings.configured : t.settings.notConfigured}
            </Badge>
          </div>
          <div className="flex items-center justify-between border-t border-border pt-3">
            <span>{t.settings.libreTranslateLabel}</span>
            <Badge variant={libreTranslateConfigured ? "success" : "neutral"}>
              {libreTranslateConfigured ? t.settings.configured : t.settings.notConfigured}
            </Badge>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.curriculumCard}</CardTitle>
          <CardDescription>{t.settings.curriculumDesc}</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2.5">
          <Button asChild variant="secondary">
            <Link href="/path">
              <GitBranch /> {t.settings.updatePathLink}
            </Link>
          </Button>
          <Button asChild variant="accent">
            <Link href="/onboarding">
              <Sparkles /> {t.settings.rebuildPathLink}
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
