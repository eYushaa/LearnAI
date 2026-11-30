import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { DEMO_PROGRESS_COOKIE, demoCookieOptions } from "@/lib/auth/demo-token";
import { serializeDemoProgressCookie } from "@/lib/demo/cookie-state";
import { getActivePath, getNode, getNodes, getProgress, upsertProgress } from "@/lib/db/curriculum";
import { getAttempt, markAttemptApplied } from "@/lib/db/lessons";
import { logActivity } from "@/lib/db/activity";
import { getProfile } from "@/lib/db/profile";
import { computeNodeStates } from "@/lib/services/progression";

const CompleteSchema = z.object({
  attemptId: z.string().min(1),
});

export const POST = route<{ params: Promise<{ id: string }> }>("lessons.complete", async (req, ctx) => {
  const { id: nodeId } = await ctx.params;
  const db = await getDb();
  const body = await parseBody(req, CompleteSchema);

  const [node, attempt, profile] = await Promise.all([
    getNode(db, nodeId),
    getAttempt(db, body.attemptId),
    getProfile(db),
  ]);
  if (!node || !attempt || attempt.nodeId !== node.id) {
    throw new ApiError("NOT_FOUND", "Attempt or lesson not found.");
  }

  const path = await getActivePath(db);
  if (!path) throw new ApiError("NOT_FOUND", "Active learning path not found.");

  const allNodes = await getNodes(db, path.id);
  const beforeProgress = await getProgress(
    db,
    allNodes.map((n) => n.id),
  );
  const beforeStates = computeNodeStates(allNodes, beforeProgress, path.startingLevel);
  const prevAvailable = new Set(
    beforeStates.nodes.filter((n) => n.status !== "locked").map((n) => n.id),
  );

  const existingProg = beforeProgress.find((p) => p.nodeId === node.id);
  if (!attempt.applied) {
    const bestScore = Math.max(existingProg?.bestScore ?? 0, attempt.score);
    const wasCompleted = existingProg?.status === "completed";
    const status = wasCompleted || attempt.passed ? "completed" : "in_progress";
    await upsertProgress(db, node.id, {
      status,
      bestScore,
      attempts: (existingProg?.attempts ?? 0) + 1,
      completedAt: status === "completed" ? existingProg?.completedAt ?? new Date().toISOString() : null,
    });
    await markAttemptApplied(db, attempt.id);
    const minutes = Math.max(2, Math.min(45, Math.round((attempt.durationSeconds || node.estimatedMinutes * 60) / 60)));
    await logActivity(db, { kind: "lesson", minutes, refId: node.id, label: node.title });
  }

  const afterProgress = await getProgress(
    db,
    allNodes.map((n) => n.id),
  );
  const afterStates = computeNodeStates(allNodes, afterProgress, path.startingLevel);
  const newlyUnlocked = afterStates.nodes.filter((n) => n.status !== "locked" && !prevAvailable.has(n.id));

  const isTr = profile.uiLocale === "tr";
  let revisionRecommendation: string;
  if (attempt.weakAreas.length > 0) {
    revisionRecommendation = isTr
      ? `Sonraki çalışmanızda "${attempt.weakAreas.join(", ")}" konularını pekiştirin ve yeni kelimeleri Kelime Defterinize kaydedin.`
      : `Next, reinforce "${attempt.weakAreas.join(", ")}" and save key words to your Vocabulary Notebook.`;
  } else if (attempt.passed) {
    revisionRecommendation = isTr
      ? "Harika ilerleme! Sıradaki açık birime geçebilir veya Yapay Zekâ Eğitmeniyle öğrendiklerinizi konuşarak pekiştirebilirsiniz."
      : "Great momentum! Continue to the next unlocked unit or practice what you learned with the AI Tutor.";
  } else {
    revisionRecommendation = isTr
      ? "Konu notlarını kısaca gözden geçirip alıştırmaları yeniden çözerek %65 barajını geçebilirsiniz."
      : "Review the lesson notes briefly and retry the exercises to pass the 65% threshold.";
  }

  const payload = {
    applied: true,
    passed: attempt.passed,
    newlyUnlocked,
    nextNode: afterStates.summary.nextNode,
    summary: afterStates.summary,
    revisionRecommendation,
  };
  if (db.mode === "memory") {
    const res = NextResponse.json({ data: payload });
    res.cookies.set(
      DEMO_PROGRESS_COOKIE,
      serializeDemoProgressCookie(db.userId, allNodes, afterProgress),
      demoCookieOptions(req),
    );
    return res;
  }
  return ok(payload);
});
