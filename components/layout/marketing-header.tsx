"use client";

import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";
import { useI18n } from "@/lib/i18n/client";

export function MarketingHeader({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2 text-sm font-semibold tracking-tight text-foreground">
          <span className="flex size-7 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <Compass className="size-4" />
          </span>
          <span>{t.common.appName}</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 text-sm text-muted-foreground md:flex">
          <Link href="/#features" className="transition-colors hover:text-foreground">
            {t.landing.navFeatures}
          </Link>
          <Link href="/#how-it-works" className="transition-colors hover:text-foreground">
            {t.landing.navHowItWorks}
          </Link>
          <Link href="/explore" className="transition-colors hover:text-foreground">
            {t.landing.navExplore}
          </Link>
          <Link href="/privacy" className="transition-colors hover:text-foreground">
            {t.landing.navPrivacy}
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <LocaleSwitcher />
          <ThemeToggle />
          {signedIn ? (
            <Button asChild size="sm" variant="primary">
              <Link href="/dashboard">{t.landing.ctaDashboard}</Link>
            </Button>
          ) : (
            <>
              <Button asChild size="sm" variant="ghost" className="hidden sm:inline-flex">
                <Link href="/login">{t.landing.ctaLogin}</Link>
              </Button>
              <Button asChild size="sm" variant="primary">
                <Link href="/register">{t.landing.ctaStart}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
