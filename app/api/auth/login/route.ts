import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hydrateDemoAccountsFromCookie, loginDemoUser } from "@/lib/db/demo-auth";
import { getMemoryStore } from "@/lib/db/memory";
import { signDemoSession } from "@/lib/auth/session";
import { DEMO_ACCOUNTS_COOKIE, demoCookieOptions } from "@/lib/auth/demo-token";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";

const LoginSchema = z.object({
  email: z.string().email().max(200),
  password: z.string().min(6).max(200),
});

export const POST = route("auth.login", async (req) => {
  const body = await parseBody(req, LoginSchema);

  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    const { data, error } = await sb.auth.signInWithPassword({
      email: body.email.trim(),
      password: body.password,
    });
    if (error || !data.user) {
      const msg = error?.message ?? "Invalid email or password.";
      console.warn(`[auth.login] supabase error status=${error?.status ?? "-"} code=${error?.code ?? "-"}`);
      if (msg.toLowerCase().includes("confirm")) {
        throw new ApiError("UNAUTHORIZED", "Please confirm your email address before signing in.");
      }
      throw new ApiError("UNAUTHORIZED", msg);
    }
    return ok({ userId: data.user.id, email: data.user.email, mode: "supabase" as const });
  }

  const cookieStore = await cookies();
  const store = getMemoryStore();
  hydrateDemoAccountsFromCookie(store, cookieStore.get(DEMO_ACCOUNTS_COOKIE)?.value);

  const user = loginDemoUser({ email: body.email, password: body.password });
  const prof = store.profiles.find((p) => p.id === user.id);
  const res = NextResponse.json({ data: { userId: user.id, email: user.email, mode: "demo" as const } });
  res.cookies.set(
    DEMO_COOKIE,
    signDemoSession({
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      uiLocale: prof?.uiLocale ?? "tr",
    }),
    demoCookieOptions(req),
  );
  return res;
});
