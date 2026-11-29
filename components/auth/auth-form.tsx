"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { ErrorState } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { apiFetch, ApiClientError, errorMessage } from "@/lib/api/client";

export function AuthForm({
  mode,
  supabaseConfigured,
  nextPath = "/dashboard",
}: {
  mode: "login" | "register";
  supabaseConfigured: boolean;
  nextPath?: string;
}) {
  const { t } = useI18n();
  const router = useRouter();
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [displayName, setDisplayName] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [demoLoading, setDemoLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);

  const isRegister = mode === "register";

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (password.length < (isRegister ? 8 : 6)) {
      setError(t.auth.passwordMin);
      return;
    }

    setLoading(true);
    try {
      if (isRegister) {
        const res = await apiFetch<{ needsConfirmation: boolean }>("/api/auth/register", {
          method: "POST",
          json: { email, password, displayName: displayName || undefined },
        });
        if (res.needsConfirmation) {
          setNotice(t.auth.checkEmail);
          return;
        }
        router.push("/onboarding");
      } else {
        await apiFetch("/api/auth/login", { method: "POST", json: { email, password } });
        router.push(nextPath.startsWith("/") ? nextPath : "/dashboard");
      }
      router.refresh();
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "UNAUTHORIZED") {
        setError(t.auth.invalidCreds);
      } else {
        setError(errorMessage(err, t));
      }
    } finally {
      setLoading(false);
    }
  }

  async function onDemoEnter() {
    setError(null);
    setDemoLoading(true);
    try {
      await apiFetch("/api/auth/demo", { method: "POST" });
      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader>
        <CardTitle className="text-xl">{isRegister ? t.auth.registerTitle : t.auth.loginTitle}</CardTitle>
        <CardDescription>{isRegister ? t.auth.registerSubtitle : t.auth.loginSubtitle}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {error && <ErrorState title={error} />}
        {notice && (
          <div className="rounded-lg border border-success/30 bg-success-soft p-3 text-sm text-success">
            {notice}
          </div>
        )}

        <form onSubmit={onSubmit} className="space-y-3.5">
          {isRegister && (
            <div className="space-y-1.5">
              <Label htmlFor="displayName">{t.auth.displayName}</Label>
              <Input
                id="displayName"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder={t.auth.displayNamePlaceholder}
                autoComplete="name"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="email">{t.auth.email}</Label>
            <Input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.auth.emailPlaceholder}
              autoComplete="email"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="password">{t.auth.password}</Label>
            <Input
              id="password"
              type="password"
              required
              minLength={isRegister ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={isRegister ? t.auth.passwordHint : "••••••••"}
              autoComplete={isRegister ? "new-password" : "current-password"}
            />
          </div>

          <Button type="submit" variant="accent" className="w-full" loading={loading}>
            {loading
              ? isRegister
                ? t.auth.signingUp
                : t.auth.signingIn
              : isRegister
                ? t.auth.signUp
                : t.auth.signIn}
          </Button>
        </form>

        {!supabaseConfigured && (
          <div className="space-y-2.5 pt-2">
            <div className="relative flex items-center justify-center text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" />
              <span className="px-3">{t.auth.demoDivider}</span>
              <span className="h-px flex-1 bg-border" />
            </div>
            <Button type="button" variant="secondary" className="w-full" loading={demoLoading} onClick={onDemoEnter}>
              {t.auth.demoButton}
            </Button>
            <p className="text-center text-[11px] text-muted-foreground">{t.auth.demoNote}</p>
          </div>
        )}

        <p className="pt-1 text-center text-xs text-muted-foreground">
          {isRegister ? t.auth.haveAccount : t.auth.noAccount}{" "}
          <Link href={isRegister ? "/login" : "/register"} className="font-medium text-accent hover:underline">
            {isRegister ? t.auth.goLogin : t.auth.createAccount}
          </Link>
        </p>
      </CardContent>
    </Card>
  );
}
