"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  BookMarked,
  Flame,
  GitBranch,
  Globe,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  Sparkles,
  User,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { Mascot } from "@/components/ui/mascot";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";
import { DemoBanner } from "./demo-banner";
import type { Profile } from "@/lib/types";

export function AppShell({
  profile,
  streakCurrent = 0,
  vocabDue = 0,
  aiConfigured,
  supabaseConfigured,
  children,
}: {
  profile: Profile;
  streakCurrent?: number;
  vocabDue?: number;
  aiConfigured: boolean;
  supabaseConfigured: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const primaryNav = [
    { href: "/dashboard", label: t.common.nav.dashboard, icon: LayoutDashboard, color: "text-sky" },
    { href: "/path", label: t.common.nav.path, icon: GitBranch, color: "text-accent" },
    { href: "/translator", label: t.common.nav.translator, icon: Languages, color: "text-sky" },
    { href: "/tutor", label: t.common.nav.tutor, icon: MessageSquare, color: "text-purple" },
    { href: "/vocabulary", label: t.common.nav.vocabulary, icon: BookMarked, color: "text-flame", badge: vocabDue },
    { href: "/explore", label: t.common.nav.explore, icon: Globe, color: "text-accent" },
    { href: "/progress", label: t.common.nav.progress, icon: BarChart3, color: "text-danger" },
  ];

  const accountNav = [
    { href: "/profile", label: t.common.nav.profile, icon: User },
    { href: "/settings", label: t.common.nav.settings, icon: Settings },
  ];

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    window.location.assign("/login");
  }

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between gap-4 p-3.5">
      <div className="space-y-5">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-2xl px-2 py-1.5 text-lg font-extrabold tracking-tight text-accent"
        >
          <Mascot size={34} mood="happy" />
          <span>{t.common.appName}</span>
        </Link>

        <nav className="space-y-1" aria-label="Main">
          {primaryNav.map((item) => {
            const active =
              pathname === item.href ||
              pathname.startsWith(`${item.href}/`) ||
              (item.href === "/path" && pathname.startsWith("/lessons/"));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center justify-between gap-2.5 rounded-2xl border-2 px-3 py-2.5 text-[13.5px] font-extrabold uppercase tracking-wide transition-colors",
                  active
                    ? "border-sky bg-sky-soft text-sky-soft-foreground"
                    : "border-transparent text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className={cn("size-5 shrink-0", active ? "text-sky" : item.color)} />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof item.badge === "number" && item.badge > 0 && (
                  <span className="rounded-full bg-flame px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-1 border-t-2 border-border pt-3">
        {accountNav.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-3 rounded-2xl border-2 px-3 py-2 text-[13px] font-bold transition-colors",
                active
                  ? "border-sky bg-sky-soft text-sky-soft-foreground"
                  : "border-transparent text-muted-foreground hover:bg-surface-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-sky" : "text-muted-foreground")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <div className="mt-2 flex items-center justify-between gap-2 rounded-2xl border-2 border-border bg-surface px-3 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-extrabold text-foreground">
              {profile.displayName || profile.email || t.common.nav.account}
            </p>
            {profile.email && <p className="truncate text-[11px] font-medium text-muted-foreground">{profile.email}</p>}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleSignOut}
            aria-label={t.common.nav.signOut}
            title={t.common.nav.signOut}
          >
            <LogOut className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-accent focus:px-3 focus:py-2 focus:text-xs focus:font-bold focus:text-white"
      >
        {t.common.nav.skipToContent}
      </a>

      <DemoBanner aiConfigured={aiConfigured} supabaseConfigured={supabaseConfigured} />

      <div className="flex min-h-[calc(100vh-1px)]">
        {/* Desktop sidebar */}
        <aside className="hidden w-64 shrink-0 border-r-2 border-border bg-surface lg:block">
          <div className="sticky top-0 h-screen">{sidebarBody}</div>
        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden
            />
            <aside className="relative z-10 w-68 border-r-2 border-border bg-surface shadow-lg">
              <div className="flex justify-end p-2 pb-0">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => setMobileOpen(false)}
                  aria-label={t.common.actions.close}
                >
                  <X className="size-4" />
                </Button>
              </div>
              {sidebarBody}
            </aside>
          </div>
        )}

        {/* Main column */}
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b-2 border-border bg-surface/90 px-4 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label={t.common.nav.menu}
              >
                <Menu className="size-5" />
              </Button>
              <Link href="/dashboard" className="flex items-center gap-2 text-base font-extrabold text-accent lg:hidden">
                <Mascot size={28} />
                <span>{t.common.appName}</span>
              </Link>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Duolingo-style live status pills */}
              <Link
                href="/progress"
                className="inline-flex items-center gap-1.5 rounded-full border-2 border-border bg-surface px-2.5 py-1 text-xs font-extrabold text-flame transition-colors hover:bg-surface-muted"
                title={t.progress.kpis.streak}
              >
                <Flame className="size-4 fill-flame text-flame" />
                <span>{streakCurrent}</span>
              </Link>

              {profile.currentLevel && (
                <Link
                  href="/path"
                  className="hidden items-center gap-1 rounded-full border-2 border-border bg-accent-soft px-2.5 py-1 text-xs font-extrabold text-accent-soft-foreground sm:inline-flex"
                >
                  <Sparkles className="size-3.5" />
                  <span>{profile.currentLevel}</span>
                </Link>
              )}

              <LocaleSwitcher />
              <ThemeToggle />
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
