import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { enforceRateLimit } from "@/lib/security/rate-limit";
import { getNode } from "@/lib/db/curriculum";
import { createAttempt, getLessonByNode, saveExerciseAnswers } from "@/lib/db/lessons";
import { getLearnerContext } from "@/lib/db/profile";
import { gradeLessonSubmission } from "@/lib/services/grading";

export const maxDuration = 60;

const AnswerSchema = z.discriminatedUnion("type", [
  z.object({ exerciseId: z.string().min(1), type: z.literal("multiple_choice"), choice: z.string().max(400) }),
  z.object({ exerciseId: z.string().min(1), type: z.literal("fill_blank"), text: z.string().max(400) }),
  z.object({
    exerciseId: z.string().min(1),
    type: z.literal("ordering"),
    tokens: z.array(z.string().max(100)).max(24),
  }),
  z.object({
    exerciseId: z.string().min(1),
    type: z.literal("matching"),
    pairs: z.array(z.object({ left: z.string().max(200), right: z.string().max(200) })).max(10),
  }),
  z.object({ exerciseId: z.string().min(1), type: z.literal("translation"), text: z.string().max(2000) }),
  z.object({ exerciseId: z.string().min(1), type: z.literal("open_response"), text: z.string().max(4000) }),
]);

const SubmitSchema = z.object({
  answers: z.array(AnswerSchema).min(1).max(20),
  durationSeconds: z.number().int().min(0).max(14400).default(120),
});

export const POST = route<{ params: Promise<{ id: string }> }>("lessons.submit", async (req, ctx) => {
  const { id: nodeId } = await ctx.params;
  const db = await getDb();
  const body = await parseBody(req, SubmitSchema);

  const [node, lesson, learnerCtx] = await Promise.all([
    getNode(db, nodeId),
    getLessonByNode(db, nodeId),
    getLearnerContext(db),
  ]);
  if (!node || !lesson) throw new ApiError("NOT_FOUND", "Lesson not found.");

  await enforceRateLimit(db, "grading");

  const graded = await gradeLessonSubmission(lesson, body.answers, learnerCtx);
  const attempt = await createAttempt(db, {
    nodeId: node.id,
    lessonId: lesson.id,
    score: graded.score,
    correctCount: graded.correctCount,
    totalCount: graded.totalCount,
    passed: graded.passed,
    durationSeconds: body.durationSeconds,
    weakAreas: graded.weakAreas,
    summary: graded.summary,
  });

  await saveExerciseAnswers(
    db,
    graded.results.map((r) => ({
      attemptId: attempt.id,
      nodeId: node.id,
      exerciseId: r.exerciseId,
      exerciseType: r.type,
      skill: r.skill,
      topic: r.topic,
      userAnswer: r.userAnswer,
      isCorrect: r.correct,
      score: r.score,
      feedback: r.feedback,
    })),
  );

  return ok({
    attempt,
    results: graded.results,
  });
});
