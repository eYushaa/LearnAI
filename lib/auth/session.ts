import "server-only";
import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getMemoryStore, persistMemoryStore, type MemoryStore } from "@/lib/db/memory";
import { DEMO_COOKIE } from "@/lib/supabase/middleware";

export interface Session {
  userId: string;
  email: string | null;
  mode: "supabase" | "demo";
}

/** Data-access context: every repository function receives one of these. */
export type Db =
  | { mode: "supabase"; sb: SupabaseClient; userId: string }
  | { mode: "memory"; store: MemoryStore; userId: string };

/* --------------------------- demo session signing --------------------------- */

const globalSecret = globalThis as unknown as { __lpDemoSecret?: string };
function demoSecret(): string {
  if (process.env.DEMO_SESSION_SECRET) return process.env.DEMO_SESSION_SECRET;
  if (!globalSecret.__lpDemoSecret) {
    // Stable per local checkout so sessions survive dev-server restarts.
    globalSecret.__lpDemoSecret = crypto.createHash("sha256").update(`linguapath-demo:${process.cwd()}`).digest("hex");
  }
  return globalSecret.__lpDemoSecret;
}

export function signDemoSession(userId: string): string {
  const sig = crypto.createHmac("sha256", demoSecret()).update(userId).digest("base64url");
  return `${userId}.${sig}`;
}

function verifyDemoSession(value: string | undefined): string | null {
  if (!value) return null;
  const idx = value.lastIndexOf(".");
  if (idx <= 0) return null;
  const userId = value.slice(0, idx);
  const expected = signDemoSession(userId);
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return userId;
}

export function hashDemoPassword(password: string, salt = crypto.randomBytes(16).toString("hex")): string {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyDemoPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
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
  const userId = verifyDemoSession(cookieStore.get(DEMO_COOKIE)?.value);
  if (!userId) return null;
  const user = getMemoryStore().users.find((u) => u.id === userId);
  if (!user) return null;
  return { userId, email: user.email, mode: "demo" };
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
