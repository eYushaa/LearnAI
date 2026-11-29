import "server-only";
import crypto from "node:crypto";
import { getMemoryStore, persistMemoryStore, type DemoUser } from "@/lib/db/memory";
import { hashDemoPassword, verifyDemoPassword } from "@/lib/auth/session";
import { ApiError } from "@/lib/api/http";
import type { Locale } from "@/lib/types";

export function registerDemoUser(input: { email: string; password: string; displayName: string; uiLocale?: Locale }): DemoUser {
  const store = getMemoryStore();
  const email = input.email.trim().toLowerCase();
  if (store.users.some((u) => u.email === email)) {
    throw new ApiError("CONFLICT", "An account with this email already exists.");
  }
  const now = new Date().toISOString();
  const user: DemoUser = {
    id: crypto.randomUUID(),
    email,
    displayName: input.displayName.trim() || email.split("@")[0] || "Learner",
    passwordHash: hashDemoPassword(input.password),
    createdAt: now,
  };
  store.users.push(user);
  store.profiles.push({
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    nativeLanguage: null,
    targetLanguage: null,
    currentLevel: null,
    targetLevel: null,
    uiLocale: input.uiLocale ?? "tr",
    onboardingCompleted: false,
    createdAt: now,
  });
  store.streaks.push({ userId: user.id, current: 0, longest: 0, lastActiveDay: null });
  persistMemoryStore();
  return user;
}

export function loginDemoUser(input: { email: string; password: string }): DemoUser {
  const store = getMemoryStore();
  const email = input.email.trim().toLowerCase();
  const user = store.users.find((u) => u.email === email);
  if (!user || !verifyDemoPassword(input.password, user.passwordHash)) {
    throw new ApiError("UNAUTHORIZED", "Invalid email or password.");
  }
  return user;
}

const DEMO_ACCOUNT_EMAIL = "demo@linguapath.local";

/**
 * Finds or creates the built-in DEMO MODE user so visitors can immediately
 * test onboarding, curriculum generation, lessons, translator, tutor, and SRS.
 */
export function getOrCreateDemoAccount(uiLocale: Locale = "tr"): DemoUser {
  const store = getMemoryStore();
  const existing = store.users.find((u) => u.email === DEMO_ACCOUNT_EMAIL);
  if (existing) return existing;
  return registerDemoUser({
    email: DEMO_ACCOUNT_EMAIL,
    password: crypto.randomBytes(16).toString("hex"),
    displayName: uiLocale === "tr" ? "Demo Öğrenci" : "Demo Learner",
    uiLocale,
  });
}
