import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { cleanLine, cleanText } from "@/lib/security/sanitize";
import { getLearnerContext, upsertPreferences } from "@/lib/db/profile";
import {
  applyCurriculumUpdate,
  claimJob,
  finishJob,
  getActivePath,
  getNodes,
  getProgress,
  listVersions,
  resetJob,
} from "@/lib/db/curriculum";
import { generateCurriculumUpdate } from "@/lib/ai/curriculum-generator";
import { computeNodeStates } from "@/lib/services/progression";

export const maxDuration = 60;

const UpdateSchema = z.object({
  idempotencyKey: z.string().min(8).max(100).optional(),
  goals: z.array(z.string().min(1).max(60)).max(20).optional(),
  customGoals: z.array(z.string().min(1).max(100)).max(12).optional(),
  interests: z.array(z.string().min(1).max(60)).max(25).optional(),
  customInterests: z.array(z.string().min(1).max(100)).max(15).optional(),
  note: z.string().max(400).optional(),
});

export const POST = route("curriculum.update", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, UpdateSchema);
  const path = await getActivePath(db);
  if (!path) throw new ApiError("NOT_FOUND", "No active learning path found.");

  const idemKey =
    req.headers.get("Idempotency-Key")?.trim().slice(0, 100) ||
    body.idempotencyKey ||
    `upd_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

  const { job, created } = await claimJob(db, "curriculum_update", idemKey);
  if (!created) {
    if (job.status === "succeeded") {
      const nodes = await getNodes(db, path.id);
      const progress = await getProgress(
        db,
        nodes.map((n) => n.id),
      );
      const versions = await listVersions(db, path.id);
      return ok({ path, ...computeNodeStates(nodes, progress, path.startingLevel), versions });
    }
    if (job.status === "pending") {
      throw new ApiError("CONFLICT", "Curriculum update is already in progress.");
    }
    await resetJob(db, job.id);
  }

  await enforceRateLimit(db, "curriculumUpdate");

  try {
    const prevCtx = await getLearnerContext(db);
    const prevPrefs = prevCtx.preferences;
    await upsertPreferences(db, {
      levelUnknown: prevPrefs?.levelUnknown ?? false,
      goals: body.goals ?? prevPrefs?.goals ?? [],
      customGoals: (body.customGoals ?? prevPrefs?.customGoals ?? []).map((s) => cleanLine(s, 100)).filter(Boolean),
      interests: body.interests ?? prevPrefs?.interests ?? [],
      customInterests: (body.customInterests ?? prevPrefs?.customInterests ?? []).map((s) => cleanLine(s, 100)).filter(Boolean),
      dailyMinutes: prevPrefs?.dailyMinutes ?? 15,
      lessonLength: prevPrefs?.lessonLength ?? "short",
      styles: prevPrefs?.styles ?? ["examples", "exercises"],
      register: prevPrefs?.register ?? "mixed",
      explanationLanguage: prevPrefs?.explanationLanguage ?? "native",
    });

    const ctx = await getLearnerContext(db);
    const existingNodes = await getNodes(db, path.id);
    const existingProgress = await getProgress(
      db,
      existingNodes.map((n) => n.id),
    );
    const nextVersion = path.currentVersion + 1;

    const updated = await generateCurriculumUpdate(
      ctx,
      existingNodes,
      existingProgress,
      nextVersion,
      cleanText(body.note ?? "", 400),
    );

    const updatedPath = await applyCurriculumUpdate(db, {
      path,
      nodes: updated.nodes,
      snapshot: updated.snapshot,
      reason: updated.reason,
      meta: updated.meta,
    });

    await finishJob(db, job.id, { status: "succeeded", resultRef: `${updatedPath.id}:v${updatedPath.currentVersion}` });

    const finalNodes = await getNodes(db, updatedPath.id);
    const finalProgress = await getProgress(
      db,
      finalNodes.map((n) => n.id),
    );
    const versions = await listVersions(db, updatedPath.id);
    return ok({ path: updatedPath, ...computeNodeStates(finalNodes, finalProgress, updatedPath.startingLevel), versions });
  } catch (err) {
    await finishJob(db, job.id, { status: "failed", error: err instanceof Error ? err.message : "failed" });
    throw err;
  }
});
