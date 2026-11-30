import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMemoryStore, persistMemoryStore, type MemoryStore } from "@/lib/db/memory";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";
import {
  DEMO_ACCOUNT_EMAIL,
  DEMO_ACCOUNTS_COOKIE,
  DEMO_PROFILE_COOKIE,
  DEMO_PROGRESS_COOKIE,
  getDemoSecret,
  signSignedPayload,
  verifySignedPayload,
} from "@/lib/auth/demo-token";
import { ensureDemoUserInStore, hydrateDemoAccountsFromCookie } from "@/lib/db/demo-auth";
import { hydrateDemoStoreFromCookies } from "@/lib/demo/cookie-state";
import type { Locale } from "@/lib/types";

export interface Session {
  userId: string;
  email: string | null;
  mode: "supabase" | "demo";
}

/** Data-access context: every repository function receives one of these. */
export type Db =
  | { mode: "supabase"; sb: SupabaseClient; userId: string }
  | { mode: "memory"; store: MemoryStore; userId: string };

interface DemoSessionPayload {
  id: string;
  email: string;
  displayName: string;
  uiLocale?: Locale;
}

export function signDemoSession(user: DemoSessionPayload): string {
  return signSignedPayload(user);
}

function verifyDemoSession(value: string | undefined): DemoSessionPayload | null {
  if (!value) return null;
  const structured = verifySignedPayload<DemoSessionPayload>(value);
  if (structured?.id && structured?.email) return structured;

  // Backwards-compatible check for legacy `userId.sig` cookie format.
  const idx = value.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = value.slice(0, idx);
  const expectedSig = crypto.createHmac("sha256", getDemoSecret()).update(userId).digest("base64url");
  const expected = `${userId}.${expectedSig}`;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return { id: userId, email: DEMO_ACCOUNT_EMAIL, displayName: "Demo Learner", uiLocale: "tr" };
}

/* --------------------------------- session --------------------------------- */

export async function getSession(): Promise<Session | null> {
  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) return null;
    return { userId: data.user.id, email: data.user.email ?? null, mode: "supabase" };
  }

  const cookieStore = await cookies();
  const payload = verifyDemoSession(cookieStore.get(DEMO_COOKIE)?.value);
  if (!payload) return null;

  const store = getMemoryStore();
  hydrateDemoAccountsFromCookie(store, cookieStore.get(DEMO_ACCOUNTS_COOKIE)?.value);
  const user = ensureDemoUserInStore(store, payload);
  hydrateDemoStoreFromCookies(
    store,
    user.id,
    (name) => cookieStore.get(name)?.value,
    DEMO_PROFILE_COOKIE,
    DEMO_PROGRESS_COOKIE,
  );

  return { userId: user.id, email: user.email, mode: "demo" };
}

export class AuthError extends Error {
  constructor() {
    super("UNAUTHORIZED");
  }
}

/** Returns a user-scoped data context or throws AuthError. */
export async function getDb(): Promise<Db> {
  if (isSupabaseConfigured()) {
    const sb = await createSupabaseServerClient();
    const { data, error } = await sb.auth.getUser();
    if (error || !data.user) throw new AuthError();
    return { mode: "supabase", sb, userId: data.user.id };
  }
  const session = await getSession();
  if (!session) throw new AuthError();
  return { mode: "memory", store: getMemoryStore(), userId: session.userId };
}

export function touchMemory(db: Db) {
  if (db.mode === "memory") persistMemoryStore();
}
