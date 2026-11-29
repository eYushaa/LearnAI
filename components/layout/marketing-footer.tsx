"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { useI18n } from "@/lib/i18n/client";

export function MarketingFooter() {
  const { t } = useI18n();

  return (
    <footer className="border-t border-border bg-surface/60">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 px-4 py-8 text-xs text-muted-foreground sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2">
          <Compass className="size-4 text-accent" />
          <span className="font-medium text-foreground">{t.common.appName}</span>
          <span>· {t.common.tagline}</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/explore" className="hover:text-foreground">
            {t.landing.navExplore}
          </Link>
          <Link href="/privacy" className="hover:text-foreground">
            {t.landing.navPrivacy}
          </Link>
          <Link href="/terms" className="hover:text-foreground">
            {t.landing.navTerms}
          </Link>
          <Link href="/login" className="hover:text-foreground">
            {t.landing.ctaLogin}
          </Link>
        </div>
      </div>
    </footer>
  );
}
