import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { loginDemoUser } from "@/lib/db/demo-auth";
import { signDemoSession } from "@/lib/auth/session";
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
    if (error || !data.user) throw new ApiError("UNAUTHORIZED", "Invalid email or password.");
    return ok({ userId: data.user.id, email: data.user.email, mode: "supabase" as const });
  }

  const user = loginDemoUser({ email: body.email, password: body.password });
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
