"use client";

import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/components/ui/mascot";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";
import { useI18n } from "@/lib/i18n/client";

export function MarketingHeader({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();

  return (
    <header className="sticky top-0 z-40 border-b-2 border-border bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-accent">
          <Mascot size={34} mood="happy" />
          <span>{t.common.appName}</span>
        </Link>

        <nav aria-label="Primary" className="hidden items-center gap-6 text-sm font-bold text-muted-foreground md:flex">
          <Link href="/#features" className="transition-colors hover:text-foreground">
            {t.landing.navFeatures}
          </Link>
          <Link href="/#how-it-works" className="transition-colors hover:text-foreground">
            {t.landing.navHowItWorks}
          </Link>
          <Link href="/explore" className="transition-colors hover:text-sky">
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
            <Button asChild size="sm" variant="accent">
              <Link href="/dashboard">{t.landing.ctaDashboard}</Link>
            </Button>
          ) : (
            <>
              <Button asChild size="sm" variant="secondary" className="hidden sm:inline-flex">
                <Link href="/login">{t.landing.ctaLogin}</Link>
              </Button>
              <Button asChild size="sm" variant="accent">
                <Link href="/register">{t.landing.ctaStart}</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
