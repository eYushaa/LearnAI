import { NextResponse } from "next/server";
import { ApiError, route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { getOrCreateDemoAccount } from "@/lib/db/demo-auth";
import { signDemoSession } from "@/lib/auth/session";
import { demoCookieOptions } from "@/lib/auth/demo-token";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";
import { getLocale } from "@/lib/i18n/server";

export const POST = route("auth.demo", async (req) => {
  if (isSupabaseConfigured()) {
    throw new ApiError("FORBIDDEN", "Demo quick-login is disabled when Supabase Auth is configured.");
  }
  const locale = await getLocale();
  const user = getOrCreateDemoAccount(locale);
  const res = NextResponse.json({ data: { userId: user.id, email: user.email, mode: "demo" as const } });
  res.cookies.set(
    DEMO_COOKIE,
    signDemoSession({ id: user.id, email: user.email, displayName: user.displayName, uiLocale: locale }),
    demoCookieOptions(req),
  );
  return res;
});
