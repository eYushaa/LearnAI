import "server-only";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import type { CefrLevel, LearningPreferences, Locale, Profile } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapProfile(r: any): Profile {
  return {
    id: r.id,
    email: r.email ?? null,
    displayName: r.display_name ?? null,
    nativeLanguage: r.native_language ?? null,
    targetLanguage: r.target_language ?? null,
    currentLevel: (r.current_level as CefrLevel) ?? null,
    targetLevel: (r.target_level as CefrLevel) ?? null,
    uiLocale: (r.ui_locale as Locale) ?? "tr",
    onboardingCompleted: Boolean(r.onboarding_completed),
    createdAt: r.created_at,
  };
}

function mapPrefs(r: any): LearningPreferences {
  return {
    userId: r.user_id,
    levelUnknown: Boolean(r.level_unknown),
    goals: r.goals ?? [],
    customGoals: r.custom_goals ?? [],
    interests: r.interests ?? [],
    customInterests: r.custom_interests ?? [],
    dailyMinutes: r.daily_minutes ?? 15,
    lessonLength: r.lesson_length ?? "short",
    styles: r.styles ?? [],
    register: r.register ?? "mixed",
    explanationLanguage: r.explanation_language ?? "native",
    updatedAt: r.updated_at,
  };
}

export async function getProfile(db: Db): Promise<Profile> {
  if (db.mode === "memory") {
    let p = db.store.profiles.find((x) => x.id === db.userId);
    if (!p) {
      const user = db.store.users.find((u) => u.id === db.userId);
      p = {
        id: db.userId,
        email: user?.email ?? null,
        displayName: user?.displayName ?? null,
        nativeLanguage: null,
        targetLanguage: null,
        currentLevel: null,
        targetLevel: null,
        uiLocale: "tr",
        onboardingCompleted: false,
        createdAt: new Date().toISOString(),
      };
      db.store.profiles.push(p);
      touchMemory(db);
    }
    return p;
  }
  const { data, error } = await db.sb.from("profiles").select("*").eq("id", db.userId).maybeSingle();
  if (error) throw new DbError("profile.get", error);
  if (data) return mapProfile(data);
  // Trigger may not have run (e.g. migration applied after signup) → create lazily via upsert
  // so concurrent Server Component renders (layout + page) never collide on unique PK `id`.
  const { data: user } = await db.sb.auth.getUser();
  const displayName = (user.user?.email?.split("@")[0] ?? null)?.slice(0, 80) ?? null;
  const { data: created, error: insErr } = await db.sb
    .from("profiles")
    .upsert(
      { id: db.userId, email: user.user?.email ?? null, display_name: displayName },
      { onConflict: "id" },
    )
    .select("*")
    .single();
  if (insErr) {
    if (insErr.code === "23505") {
      const { data: existing, error: retryErr } = await db.sb
        .from("profiles")
        .select("*")
        .eq("id", db.userId)
        .single();
      if (!retryErr && existing) return mapProfile(existing);
    }
    throw new DbError("profile.create", insErr);
  }
  return mapProfile(created);
}

export type ProfilePatch = Partial<
  Pick<Profile, "displayName" | "nativeLanguage" | "targetLanguage" | "currentLevel" | "targetLevel" | "uiLocale" | "onboardingCompleted">
>;

export async function updateProfile(db: Db, patch: ProfilePatch): Promise<Profile> {
  if (db.mode === "memory") {
    const p = await getProfile(db);
    Object.assign(p, Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined)));
    touchMemory(db);
    return p;
  }
  await getProfile(db);
  const row: Record<string, unknown> = {};
  if (patch.displayName !== undefined) row.display_name = patch.displayName;
  if (patch.nativeLanguage !== undefined) row.native_language = patch.nativeLanguage;
  if (patch.targetLanguage !== undefined) row.target_language = patch.targetLanguage;
  if (patch.currentLevel !== undefined) row.current_level = patch.currentLevel;
  if (patch.targetLevel !== undefined) row.target_level = patch.targetLevel;
  if (patch.uiLocale !== undefined) row.ui_locale = patch.uiLocale;
  if (patch.onboardingCompleted !== undefined) row.onboarding_completed = patch.onboardingCompleted;
  const { data, error } = await db.sb.from("profiles").update(row).eq("id", db.userId).select("*").single();
  if (error) throw new DbError("profile.update", error);
  return mapProfile(data);
}

export async function getPreferences(db: Db): Promise<LearningPreferences | null> {
  if (db.mode === "memory") return db.store.preferences.find((x) => x.userId === db.userId) ?? null;
  const { data, error } = await db.sb.from("learning_preferences").select("*").eq("user_id", db.userId).maybeSingle();
  if (error) throw new DbError("preferences.get", error);
  return data ? mapPrefs(data) : null;
}

export type PreferencesInput = Omit<LearningPreferences, "userId" | "updatedAt">;

export async function upsertPreferences(db: Db, input: PreferencesInput): Promise<LearningPreferences> {
  if (db.mode === "memory") {
    const now = new Date().toISOString();
    const existing = db.store.preferences.find((x) => x.userId === db.userId);
    if (existing) Object.assign(existing, input, { updatedAt: now });
    else db.store.preferences.push({ ...input, userId: db.userId, updatedAt: now });
    touchMemory(db);
    return db.store.preferences.find((x) => x.userId === db.userId)!;
  }
  const { data, error } = await db.sb
    .from("learning_preferences")
    .upsert(
      {
        user_id: db.userId,
        level_unknown: input.levelUnknown,
        goals: input.goals,
        custom_goals: input.customGoals,
        interests: input.interests,
        custom_interests: input.customInterests,
        daily_minutes: input.dailyMinutes,
        lesson_length: input.lessonLength,
        styles: input.styles,
        register: input.register,
        explanation_language: input.explanationLanguage,
      },
      { onConflict: "user_id" },
    )
    .select("*")
    .single();
  if (error) throw new DbError("preferences.upsert", error);
  return mapPrefs(data);
}

/** Full learner profile used to build AI prompts. */
export interface LearnerContext {
  profile: Profile;
  preferences: LearningPreferences | null;
}

export async function getLearnerContext(db: Db): Promise<LearnerContext> {
  const [profile, preferences] = await Promise.all([getProfile(db), getPreferences(db)]);
  return { profile, preferences };
}
