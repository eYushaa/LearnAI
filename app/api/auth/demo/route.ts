import { NextResponse } from "next/server";
import { ApiError, route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { getOrCreateDemoAccount } from "@/lib/db/demo-auth";
import { signDemoSession } from "@/lib/auth/session";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";
import { getLocale } from "@/lib/i18n/server";

export const POST = route("auth.demo", async () => {
  if (isSupabaseConfigured()) {
    throw new ApiError("FORBIDDEN", "Demo quick-login is disabled when Supabase Auth is configured.");
  }
  const locale = await getLocale();
  const user = getOrCreateDemoAccount(locale);
  const res = NextResponse.json({ data: { userId: user.id, email: user.email, mode: "demo" as const } });
  res.cookies.set(DEMO_COOKIE, signDemoSession(user.id), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24 * 14,
  });
  return res;
});
