import { NextResponse } from "next/server";
import { route } from "@/lib/api/http";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";

export const POST = route("auth.logout", async () => {
  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    await sb.auth.signOut().catch(() => undefined);
  }
  const res = NextResponse.json({ data: { signedOut: true } });
  res.cookies.delete(DEMO_COOKIE);
  return res;
});
