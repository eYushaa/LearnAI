import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { cleanLine } from "@/lib/security/sanitize";
import { getLearnerContext, updateProfile, upsertPreferences } from "@/lib/db/profile";
import { generateCurriculumOutline } from "@/lib/ai/curriculum-generator";
import { CEFR_LEVELS, LEARNING_STYLES } from "@/lib/types";

export const maxDuration = 60;

const PlanSchema = z.object({
  nativeLanguage: z.string().min(2).max(12),
  targetLanguage: z.string().min(2).max(12),
  currentLevel: z.enum(CEFR_LEVELS),
  targetLevel: z.enum(CEFR_LEVELS),
  levelUnknown: z.boolean().default(false),
  goals: z.array(z.string().min(1).max(60)).max(20),
  customGoals: z.array(z.string().min(1).max(100)).max(12).default([]),
  interests: z.array(z.string().min(1).max(60)).max(25),
  customInterests: z.array(z.string().min(1).max(100)).max(15).default([]),
  dailyMinutes: z.number().int().min(5).max(240),
  lessonLength: z.enum(["short", "detailed"]),
  styles: z.array(z.enum(LEARNING_STYLES)).min(1).max(4),
  register: z.enum(["formal", "informal", "mixed"]),
  explanationLanguage: z.enum(["native", "target"]),
});

export const POST = route("curriculum.generate.plan", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, PlanSchema);
  if (body.nativeLanguage === body.targetLanguage) {
    throw new ApiError("VALIDATION_ERROR", "Native and target language must differ.");
  }
  if (body.goals.length + body.customGoals.length === 0) {
    throw new ApiError("VALIDATION_ERROR", "At least one goal is required.");
  }
  if (body.interests.length + body.customInterests.length === 0) {
    throw new ApiError("VALIDATION_ERROR", "At least one interest is required.");
  }

  await enforceRateLimit(db, "curriculum");

  await updateProfile(db, {
    nativeLanguage: body.nativeLanguage,
    targetLanguage: body.targetLanguage,
    currentLevel: body.levelUnknown ? "A1" : body.currentLevel,
    targetLevel: body.targetLevel,
  });

  await upsertPreferences(db, {
    levelUnknown: body.levelUnknown,
    goals: body.goals,
    customGoals: body.customGoals.map((s) => cleanLine(s, 100)).filter(Boolean),
    interests: body.interests,
    customInterests: body.customInterests.map((s) => cleanLine(s, 100)).filter(Boolean),
    dailyMinutes: body.dailyMinutes,
    lessonLength: body.lessonLength,
    styles: body.styles,
    register: body.register,
    explanationLanguage: body.explanationLanguage,
  });

  const ctx = await getLearnerContext(db);
  const res = await generateCurriculumOutline(ctx);
  return ok(res);
});
