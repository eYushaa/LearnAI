import "server-only";
import crypto from "node:crypto";
import { getMemoryStore, persistMemoryStore, type DemoUser, type MemoryStore } from "@/lib/db/memory";
import {
  DEMO_ACCOUNT_EMAIL,
  DEMO_USER_ID,
  hashDemoPassword,
  signSignedPayload,
  verifyDemoPassword,
  verifySignedPayload,
} from "@/lib/auth/demo-token";
import { ApiError } from "@/lib/api/http";
import type { Locale } from "@/lib/types";

interface StoredCookieAccount {
  id: string;
  email: string;
  displayName: string;
  passwordHash: string;
  uiLocale: Locale;
}

/**
 * Ensures a user, profile, and streak row exist in the given in-memory store.
 * Safe to call repeatedly across cold serverless Lambdas.
 */
export function ensureDemoUserInStore(
  store: MemoryStore,
  input: { id: string; email: string; displayName?: string; passwordHash?: string; uiLocale?: Locale },
): DemoUser {
  const email = input.email.trim().toLowerCase();
  let user = store.users.find((u) => u.id === input.id || u.email === email);
  const now = new Date().toISOString();

  if (!user) {
    user = {
      id: input.id,
      email,
      displayName: input.displayName?.trim() || email.split("@")[0] || "Learner",
      passwordHash: input.passwordHash ?? hashDemoPassword(crypto.randomBytes(16).toString("hex")),
      createdAt: now,
    };
    store.users.push(user);
  } else if (input.passwordHash && !user.passwordHash) {
    user.passwordHash = input.passwordHash;
  }

  if (!store.profiles.some((p) => p.id === user.id)) {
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
  }

  if (!store.streaks.some((s) => s.userId === user.id)) {
    store.streaks.push({ userId: user.id, current: 0, longest: 0, lastActiveDay: null });
  }

  return user;
}

/** Restores user-created demo accounts from the signed `lp_demo_accounts` cookie on cold Lambdas. */
export function hydrateDemoAccountsFromCookie(store: MemoryStore, cookieValue: string | undefined): void {
  const accounts = verifySignedPayload<StoredCookieAccount[]>(cookieValue);
  if (!Array.isArray(accounts)) return;
  for (const acc of accounts) {
    if (!acc?.id || !acc?.email || !acc?.passwordHash) continue;
    ensureDemoUserInStore(store, acc);
  }
}

/** Serializes up to 5 non-built-in registered demo accounts into a signed cookie payload. */
export function serializeDemoAccountsCookie(store: MemoryStore): string {
  const list: StoredCookieAccount[] = store.users
    .filter((u) => u.id !== DEMO_USER_ID && u.email !== DEMO_ACCOUNT_EMAIL)
    .slice(-5)
    .map((u) => {
      const prof = store.profiles.find((p) => p.id === u.id);
      return {
        id: u.id,
        email: u.email,
        displayName: u.displayName,
        passwordHash: u.passwordHash,
        uiLocale: prof?.uiLocale ?? "tr",
      };
    });
  return signSignedPayload(list);
}

export function registerDemoUser(input: { email: string; password: string; displayName: string; uiLocale?: Locale }): DemoUser {
  const store = getMemoryStore();
  const email = input.email.trim().toLowerCase();
  if (store.users.some((u) => u.email === email)) {
    throw new ApiError("CONFLICT", "An account with this email already exists.");
  }
  const user = ensureDemoUserInStore(store, {
    id: crypto.randomUUID(),
    email,
    displayName: input.displayName.trim() || email.split("@")[0] || "Learner",
    passwordHash: hashDemoPassword(input.password),
    uiLocale: input.uiLocale ?? "tr",
  });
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

/**
 * Finds or creates the built-in DEMO MODE user with a deterministic ID
 * so every serverless Lambda resolves the exact same demo account.
 */
export function getOrCreateDemoAccount(uiLocale: Locale = "tr"): DemoUser {
  const store = getMemoryStore();
  const existing = store.users.find((u) => u.id === DEMO_USER_ID || u.email === DEMO_ACCOUNT_EMAIL);
  if (existing) return existing;
  const user = ensureDemoUserInStore(store, {
    id: DEMO_USER_ID,
    email: DEMO_ACCOUNT_EMAIL,
    displayName: uiLocale === "tr" ? "Demo Öğrenci" : "Demo Learner",
    uiLocale,
  });
  persistMemoryStore();
  return user;
}
