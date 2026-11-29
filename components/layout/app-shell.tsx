"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  BookMarked,
  Compass,
  GitBranch,
  Globe,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageSquare,
  Settings,
  User,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/client";
import { Button } from "@/components/ui/button";
import { LocaleSwitcher } from "./locale-switcher";
import { ThemeToggle } from "./theme-toggle";
import { DemoBanner } from "./demo-banner";
import type { Profile } from "@/lib/types";

export function AppShell({
  profile,
  aiConfigured,
  supabaseConfigured,
  children,
}: {
  profile: Profile;
  aiConfigured: boolean;
  supabaseConfigured: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = React.useState(false);

  React.useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  const primaryNav = [
    { href: "/dashboard", label: t.common.nav.dashboard, icon: LayoutDashboard },
    { href: "/path", label: t.common.nav.path, icon: GitBranch },
    { href: "/translator", label: t.common.nav.translator, icon: Languages },
    { href: "/tutor", label: t.common.nav.tutor, icon: MessageSquare },
    { href: "/vocabulary", label: t.common.nav.vocabulary, icon: BookMarked },
    { href: "/explore", label: t.common.nav.explore, icon: Globe },
    { href: "/progress", label: t.common.nav.progress, icon: BarChart3 },
  ];

  const accountNav = [
    { href: "/profile", label: t.common.nav.profile, icon: User },
    { href: "/settings", label: t.common.nav.settings, icon: Settings },
  ];

  async function handleSignOut() {
    await fetch("/api/auth/logout", { method: "POST" }).catch(() => undefined);
    router.push("/login");
    router.refresh();
  }

  const sidebarBody = (
    <div className="flex h-full flex-col justify-between gap-4 p-3">
      <div className="space-y-5">
        <Link
          href="/dashboard"
          className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-semibold tracking-tight text-foreground"
        >
          <span className="flex size-7 items-center justify-center rounded-md bg-accent text-accent-foreground">
            <Compass className="size-4" />
          </span>
          <span>{t.common.appName}</span>
        </Link>

        <nav className="space-y-0.5" aria-label="Main">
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
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors",
                  active
                    ? "bg-surface text-foreground shadow-xs border border-border"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                )}
              >
                <Icon className={cn("size-4 shrink-0", active ? "text-accent" : "text-muted-foreground")} />
                <span className="truncate">{item.label}</span>
              </Link>
            );
          })}
        </nav>
      </div>

      <div className="space-y-1 border-t border-border pt-3">
        {accountNav.map((item) => {
          const active = pathname === item.href;
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition-colors",
                active
                  ? "bg-surface text-foreground shadow-xs border border-border"
                  : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-4 shrink-0", active ? "text-accent" : "text-muted-foreground")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}

        <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-border bg-surface px-2.5 py-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-foreground">
              {profile.displayName || profile.email || t.common.nav.account}
            </p>
            {profile.email && <p className="truncate text-[11px] text-muted-foreground">{profile.email}</p>}
          </div>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={handleSignOut}
            aria-label={t.common.nav.signOut}
            title={t.common.nav.signOut}
          >
            <LogOut className="size-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-foreground focus:px-3 focus:py-2 focus:text-xs focus:text-background"
      >
        {t.common.nav.skipToContent}
      </a>

      <DemoBanner aiConfigured={aiConfigured} supabaseConfigured={supabaseConfigured} />

      <div className="flex min-h-[calc(100vh-1px)]">
        {/* Desktop sidebar */}
        <aside className="hidden w-60 shrink-0 border-r border-border bg-surface-muted/40 lg:block">
          <div className="sticky top-0 h-screen">{sidebarBody}</div>
        </aside>

        {/* Mobile drawer */}
        {mobileOpen && (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div
              className="fixed inset-0 bg-black/30 backdrop-blur-[2px]"
              onClick={() => setMobileOpen(false)}
              aria-hidden
            />
            <aside className="relative z-10 w-64 border-r border-border bg-background shadow-lg">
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
          <header className="sticky top-0 z-30 flex h-13 items-center justify-between gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="lg:hidden"
                onClick={() => setMobileOpen(true)}
                aria-label={t.common.nav.menu}
              >
                <Menu className="size-4" />
              </Button>
              <Link href="/dashboard" className="flex items-center gap-2 text-sm font-semibold lg:hidden">
                <Compass className="size-4 text-accent" />
                <span>{t.common.appName}</span>
              </Link>
            </div>

            <div className="flex items-center gap-2">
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
