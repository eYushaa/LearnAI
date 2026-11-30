import { ApiError, ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getActivePath, getNode, getNodes, getProgress, upsertProgress } from "@/lib/db/curriculum";
import { createLesson, getLessonByNode, listAttempts, listRecentExerciseAnswers } from "@/lib/db/lessons";
import { getLearnerContext } from "@/lib/db/profile";
import { computeNodeStates } from "@/lib/services/progression";
import { generateLessonForNode } from "@/lib/ai/lesson-generator";
import { toPublicLesson } from "@/lib/services/grading-pure";

export const maxDuration = 60;

export const GET = route<{ params: Promise<{ id: string }> }>("lessons.get", async (_req, ctx) => {
  const { id: nodeId } = await ctx.params;
  const db = await getDb();
  const node = await getNode(db, nodeId);
  if (!node) throw new ApiError("NOT_FOUND", "Learning unit not found.");

  const path = await getActivePath(db);
  if (!path || path.id !== node.pathId) throw new ApiError("NOT_FOUND", "Learning path not found.");

  const allNodes = await getNodes(db, path.id);
  const progress = await getProgress(
    db,
    allNodes.map((n) => n.id),
  );
  const { nodes: withState } = computeNodeStates(allNodes, progress, path.startingLevel);
  const stateNode = withState.find((n) => n.id === node.id);
  if (!stateNode) throw new ApiError("NOT_FOUND", "Learning unit not found.");

  if (stateNode.status === "locked") {
    return ok({
      locked: true,
      node: stateNode,
      lesson: null,
      attempts: [],
    });
  }

  let lesson = await getLessonByNode(db, node.id);
  if (!lesson) {
    await enforceRateLimit(db, "lesson");
    const [learnerCtx, recentAnswers] = await Promise.all([
      getLearnerContext(db),
      listRecentExerciseAnswers(db, 40),
    ]);

    const weakCounts = new Map<string, number>();
    for (const ans of recentAnswers) {
      if (!ans.isCorrect && ans.topic) weakCounts.set(ans.topic, (weakCounts.get(ans.topic) ?? 0) + 1);
    }
    const weakAreas = Array.from(weakCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([t]) => t);

    const generated = await generateLessonForNode(node, learnerCtx, weakAreas);
    lesson = await createLesson(db, {
      nodeId: node.id,
      content: generated.content,
      source: generated.source,
      model: generated.model,
    });
  }

  // Mark available nodes as in_progress once opened.
  if (stateNode.status === "available") {
    await upsertProgress(db, node.id, {
      status: "in_progress",
      bestScore: stateNode.bestScore ?? 0,
      attempts: stateNode.attempts,
    });
    stateNode.status = "in_progress";
  }

  const attempts = await listAttempts(db, { nodeId: node.id, limit: 10 });

  return ok({
    locked: false,
    node: stateNode,
    lesson: toPublicLesson(lesson),
    attempts,
    targetLanguage: path.targetLanguage,
  });
});
