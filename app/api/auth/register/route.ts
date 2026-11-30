import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  hydrateDemoAccountsFromCookie,
  registerDemoUser,
  serializeDemoAccountsCookie,
} from "@/lib/db/demo-auth";
import { getMemoryStore } from "@/lib/db/memory";
import { signDemoSession } from "@/lib/auth/session";
import { DEMO_ACCOUNTS_COOKIE, demoCookieOptions } from "@/lib/auth/demo-token";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";
import { getLocale } from "@/lib/i18n/server";

const RegisterSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(8).max(200),
  displayName: z.string().min(1).max(80).optional(),
});

export const POST = route("auth.register", async (req) => {
  const body = await parseBody(req, RegisterSchema);
  const locale = await getLocale();

  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    const origin = new URL(req.url).origin;
    const { data, error } = await sb.auth.signUp({
      email: body.email.trim(),
      password: body.password,
      options: {
        emailRedirectTo: `${origin}/auth/callback`,
        data: { display_name: body.displayName?.trim() || body.email.split("@")[0] },
      },
    });
    if (error) {
      const msg = error.message || "Registration failed.";
      const lower = msg.toLowerCase();
      console.warn(`[auth.register] supabase error status=${error.status ?? "-"} code=${error.code ?? "-"}`);
      if (lower.includes("already")) {
        throw new ApiError("CONFLICT", "An account with this email already exists.");
      }
      if (error.status === 429 || lower.includes("rate limit")) {
        throw new ApiError("RATE_LIMITED", msg);
      }
      if (lower.includes("database error")) {
        throw new ApiError("DATABASE_ERROR", msg);
      }
      throw new ApiError("VALIDATION_ERROR", msg);
    }
    return ok({
      userId: data.user?.id ?? null,
      needsConfirmation: !data.session,
      mode: "supabase" as const,
    });
  }

  const cookieStore = await cookies();
  const store = getMemoryStore();
  hydrateDemoAccountsFromCookie(store, cookieStore.get(DEMO_ACCOUNTS_COOKIE)?.value);

  const user = registerDemoUser({
    email: body.email,
    password: body.password,
    displayName: body.displayName || body.email.split("@")[0] || "Learner",
    uiLocale: locale,
  });

  const opts = demoCookieOptions(req);
  const res = NextResponse.json({
    data: { userId: user.id, needsConfirmation: false, mode: "demo" as const },
  });
  res.cookies.set(
    DEMO_COOKIE,
    signDemoSession({ id: user.id, email: user.email, displayName: user.displayName, uiLocale: locale }),
    opts,
  );
  res.cookies.set(DEMO_ACCOUNTS_COOKIE, serializeDemoAccountsCookie(store), opts);
  return res;
});
