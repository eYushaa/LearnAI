import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { DEMO_PROFILE_COOKIE, DEMO_PROGRESS_COOKIE, demoCookieOptions } from "@/lib/auth/demo-token";
import { serializeDemoProfileCookie } from "@/lib/demo/cookie-state";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { cleanLine } from "@/lib/security/sanitize";
import { updateProfile, upsertPreferences, getLearnerContext } from "@/lib/db/profile";
import {
  archivePath,
  claimJob,
  createPathWithNodes,
  finishJob,
  getActivePath,
  getNodes,
  getProgress,
  resetJob,
} from "@/lib/db/curriculum";
import { generateCurriculum } from "@/lib/ai/curriculum-generator";
import { computeNodeStates } from "@/lib/services/progression";
import { logActivity } from "@/lib/db/activity";
import { CEFR_LEVELS, LEARNING_STYLES } from "@/lib/types";

export const maxDuration = 60;

const GenerateSchema = z.object({
  idempotencyKey: z.string().min(8).max(100).optional(),
  reset: z.boolean().optional(),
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

export const POST = route("curriculum.generate", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, GenerateSchema);
  if (body.nativeLanguage === body.targetLanguage) {
    throw new ApiError("VALIDATION_ERROR", "Native and target language must differ.");
  }
  if (body.goals.length + body.customGoals.length === 0) {
    throw new ApiError("VALIDATION_ERROR", "At least one goal is required.");
  }
  if (body.interests.length + body.customInterests.length === 0) {
    throw new ApiError("VALIDATION_ERROR", "At least one interest is required.");
  }

  const idemKey =
    req.headers.get("Idempotency-Key")?.trim().slice(0, 100) ||
    body.idempotencyKey ||
    `gen_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const { job, created } = await claimJob(db, "curriculum", idemKey);
  if (!created) {
    if (job.status === "succeeded") {
      const existing = await getActivePath(db);
      if (existing) {
        const nodes = await getNodes(db, existing.id);
        const progress = await getProgress(
          db,
          nodes.map((n) => n.id),
        );
        return ok({ path: existing, ...computeNodeStates(nodes, progress, existing.startingLevel) });
      }
    } else if (job.status === "pending") {
      throw new ApiError("CONFLICT", "Curriculum generation is already in progress.");
    } else {
      await resetJob(db, job.id);
    }
  }

  await enforceRateLimit(db, "curriculum");

  try {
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

    const existing = await getActivePath(db);
    if (existing) {
      if (!body.reset) {
        const nodes = await getNodes(db, existing.id);
        const progress = await getProgress(
          db,
          nodes.map((n) => n.id),
        );
        await finishJob(db, job.id, { status: "succeeded", resultRef: existing.id });
        return ok({ path: existing, ...computeNodeStates(nodes, progress, existing.startingLevel) });
      }
      await archivePath(db, existing.id);
    }

    const ctx = await getLearnerContext(db);
    const generated = await generateCurriculum(ctx);
    const path = await createPathWithNodes(db, {
      path: {
        title: generated.title,
        description: generated.description,
        nativeLanguage: body.nativeLanguage,
        targetLanguage: body.targetLanguage,
        startingLevel: generated.startingLevel,
        targetLevel: generated.targetLevel,
        estimatedDays: generated.estimatedDays,
        source: generated.source,
      },
      nodes: generated.nodes,
      snapshot: generated.snapshot,
      reason: "Initial personalized curriculum",
    });

    await updateProfile(db, { onboardingCompleted: true });
    await logActivity(db, { kind: "curriculum", minutes: 2, refId: path.id, label: path.title });
    await finishJob(db, job.id, { status: "succeeded", resultRef: path.id });

    const nodes = await getNodes(db, path.id);
    const progress = await getProgress(
      db,
      nodes.map((n) => n.id),
    );
    const payload = { path, ...computeNodeStates(nodes, progress, path.startingLevel) };
    if (db.mode === "memory") {
      const updatedCtx = await getLearnerContext(db);
      const res = NextResponse.json({ data: payload });
      if (updatedCtx.preferences) {
        res.cookies.set(
          DEMO_PROFILE_COOKIE,
          serializeDemoProfileCookie(db.userId, updatedCtx.profile, updatedCtx.preferences),
          demoCookieOptions(req),
        );
      }
      if (body.reset) {
        res.cookies.delete(DEMO_PROGRESS_COOKIE);
      }
      return res;
    }
    return ok(payload);
  } catch (err) {
    await finishJob(db, job.id, {
      status: "failed",
      error: err instanceof Error ? err.message : "failed",
    });
    throw err;
  }
});
