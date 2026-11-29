import { z } from "zod";
import { ok, parseBody, route } from "@/lib/api/http";
import { getDb, getSession } from "@/lib/auth/session";
import { getLearnerContext, updateProfile, upsertPreferences } from "@/lib/db/profile";
import { CEFR_LEVELS, LEARNING_STYLES } from "@/lib/types";
import { cleanLine } from "@/lib/security/sanitize";
import { LOCALE_COOKIE } from "@/lib/i18n/config";
import { NextResponse } from "next/server";

const PreferencesPatchSchema = z.object({
  levelUnknown: z.boolean().optional(),
  goals: z.array(z.string().min(1).max(60)).max(20).optional(),
  customGoals: z.array(z.string().min(1).max(100)).max(12).optional(),
  interests: z.array(z.string().min(1).max(60)).max(25).optional(),
  customInterests: z.array(z.string().min(1).max(100)).max(15).optional(),
  dailyMinutes: z.number().int().min(5).max(240).optional(),
  lessonLength: z.enum(["short", "detailed"]).optional(),
  styles: z.array(z.enum(LEARNING_STYLES)).max(4).optional(),
  register: z.enum(["formal", "informal", "mixed"]).optional(),
  explanationLanguage: z.enum(["native", "target"]).optional(),
});

const ProfilePatchSchema = z.object({
  displayName: z.string().min(1).max(80).optional(),
  nativeLanguage: z.string().min(2).max(12).optional(),
  targetLanguage: z.string().min(2).max(12).optional(),
  currentLevel: z.enum(CEFR_LEVELS).optional(),
  targetLevel: z.enum(CEFR_LEVELS).optional(),
  uiLocale: z.enum(["tr", "en"]).optional(),
  preferences: PreferencesPatchSchema.optional(),
});

export const GET = route("profile.get", async () => {
  const db = await getDb();
  const ctx = await getLearnerContext(db);
  return ok(ctx);
});

export const PATCH = route("profile.patch", async (req) => {
  const body = await parseBody(req, ProfilePatchSchema);
  const session = await getSession();

  // Allow locale cookie persistence gracefully even when unauthenticated.
  if (!session && body.uiLocale && Object.keys(body).length === 1) {
    const res = NextResponse.json({ data: { uiLocale: body.uiLocale } });
    res.cookies.set(LOCALE_COOKIE, body.uiLocale, { path: "/", maxAge: 31536000, sameSite: "lax" });
    return res;
  }

  const db = await getDb();
  const profile = await updateProfile(db, {
    displayName: body.displayName !== undefined ? cleanLine(body.displayName, 80) : undefined,
    nativeLanguage: body.nativeLanguage,
    targetLanguage: body.targetLanguage,
    currentLevel: body.currentLevel,
    targetLevel: body.targetLevel,
    uiLocale: body.uiLocale,
  });

  let preferences = (await getLearnerContext(db)).preferences;
  if (body.preferences) {
    const prev = preferences;
    const p = body.preferences;
    preferences = await upsertPreferences(db, {
      levelUnknown: p.levelUnknown ?? prev?.levelUnknown ?? false,
      goals: p.goals ?? prev?.goals ?? [],
      customGoals: (p.customGoals ?? prev?.customGoals ?? []).map((s) => cleanLine(s, 100)).filter(Boolean),
      interests: p.interests ?? prev?.interests ?? [],
      customInterests: (p.customInterests ?? prev?.customInterests ?? []).map((s) => cleanLine(s, 100)).filter(Boolean),
      dailyMinutes: p.dailyMinutes ?? prev?.dailyMinutes ?? 15,
      lessonLength: p.lessonLength ?? prev?.lessonLength ?? "short",
      styles: p.styles ?? prev?.styles ?? ["examples", "exercises"],
      register: p.register ?? prev?.register ?? "mixed",
      explanationLanguage: p.explanationLanguage ?? prev?.explanationLanguage ?? "native",
    });
  }

  const res = NextResponse.json({ data: { profile, preferences } });
  if (body.uiLocale) {
    res.cookies.set(LOCALE_COOKIE, body.uiLocale, { path: "/", maxAge: 31536000, sameSite: "lax" });
  }
  return res;
});
