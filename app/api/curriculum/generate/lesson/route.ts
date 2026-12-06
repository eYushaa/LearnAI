import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getActivePath, getNode } from "@/lib/db/curriculum";
import { createLesson, getLessonByNode } from "@/lib/db/lessons";
import { getLearnerContext } from "@/lib/db/profile";
import { generateLessonForNode } from "@/lib/ai/lesson-generator";

export const maxDuration = 60;

const PrebuildSchema = z.object({
  nodeId: z.string().min(1).max(80),
});

export const POST = route("curriculum.generate.lesson", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, PrebuildSchema);

  const [node, path] = await Promise.all([getNode(db, body.nodeId), getActivePath(db)]);
  if (!node || !path || node.pathId !== path.id) {
    throw new ApiError("NOT_FOUND", "Learning unit not found.");
  }

  const existing = await getLessonByNode(db, node.id);
  if (existing) {
    return ok({
      nodeId: node.id,
      title: node.title,
      alreadyExists: true,
      exerciseCount: existing.content.exercises.length,
      sectionCount: existing.content.sections.length,
      model: existing.model,
      source: existing.source,
    });
  }

  await enforceRateLimit(db, "lessonPrebuild");
  const learnerCtx = await getLearnerContext(db);
  const generated = await generateLessonForNode(node, learnerCtx, []);
  const saved = await createLesson(db, {
    nodeId: node.id,
    content: generated.content,
    source: generated.source,
    model: generated.model,
  });

  return ok({
    nodeId: node.id,
    title: node.title,
    alreadyExists: false,
    exerciseCount: saved.content.exercises.length,
    sectionCount: saved.content.sections.length,
    model: saved.model,
    source: saved.source,
  });
});
