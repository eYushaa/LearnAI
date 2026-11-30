import "server-only";
import type { LearnerContext } from "@/lib/db/profile";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { FeedbackBatchSchema } from "./schemas";
import { feedbackPrompt } from "./prompts";
import { gradeDemoOpenAnswer } from "@/lib/demo/generators";
import type { Exercise, ExerciseResult } from "@/lib/types";

export async function gradeOpenExercises(
  queue: {
    exercise: Extract<Exercise, { type: "translation" | "open_response" }>;
    userText: string;
  }[],
  ctx: LearnerContext,
): Promise<ExerciseResult[]> {
  if (queue.length === 0) return [];

  if (!(await isAIConfigured())) {
    return queue.map((q) => gradeDemoOpenAnswer(q.exercise, q.userText, ctx.profile.uiLocale));
  }

  // Filter empty answers locally to avoid paying tokens for blank text.
  const nonEmpty = queue.filter((q) => q.userText.trim().length > 0);
  const byId = new Map<string, { score: number; correct: boolean; feedback: string; improved?: string }>();

  if (nonEmpty.length > 0) {
    const { data } = await generateStructured({
      operation: "lesson.feedback",
      messages: feedbackPrompt(
        nonEmpty.map((q) => ({
          id: q.exercise.id,
          type: q.exercise.type,
          prompt: q.exercise.prompt,
          reference: q.exercise.type === "translation" ? q.exercise.reference : q.exercise.sampleAnswer,
          userText: q.userText,
          topic: q.exercise.topic,
        })),
        ctx,
      ),
      schema: FeedbackBatchSchema,
      temperature: 0.2,
      maxTokens: 2048,
    });

    for (const item of data.items) {
      byId.set(item.exerciseId, item);
    }
  }

  return queue.map(({ exercise, userText }) => {
    const expected = exercise.type === "translation" ? exercise.reference : exercise.sampleAnswer;
    if (!userText.trim()) {
      return {
        exerciseId: exercise.id,
        type: exercise.type,
        skill: exercise.skill,
        topic: exercise.topic,
        correct: false,
        score: 0,
        userAnswer: "",
        expected,
        feedback: ctx.profile.uiLocale === "tr" ? "Yanıt boş bırakıldı." : "No answer provided.",
      };
    }
    const graded = byId.get(exercise.id);
    if (!graded) {
      return {
        exerciseId: exercise.id,
        type: exercise.type,
        skill: exercise.skill,
        topic: exercise.topic,
        correct: false,
        score: 0,
        userAnswer: userText,
        expected,
        feedback: exercise.explanation,
      };
    }
    const score = Math.max(0, Math.min(1, Math.round(graded.score * 100) / 100));
    return {
      exerciseId: exercise.id,
      type: exercise.type,
      skill: exercise.skill,
      topic: exercise.topic,
      correct: graded.correct || score >= 0.7,
      score,
      userAnswer: userText,
      expected,
      feedback: graded.feedback,
      improved: graded.improved,
    };
  });
}
