import "server-only";
import type { LearnerContext } from "@/lib/db/profile";
import { gradeOpenExercises } from "@/lib/ai/feedback";
import { gradeDeterministicExercise } from "./grading-pure";
import type {
  Exercise,
  ExerciseAnswerInput,
  ExerciseResult,
  Lesson,
} from "@/lib/types";

export const PASS_SCORE = 65;

export interface GradedSubmission {
  results: ExerciseResult[];
  score: number;
  correctCount: number;
  totalCount: number;
  passed: boolean;
  weakAreas: string[];
  summary: string;
}

export async function gradeLessonSubmission(
  lesson: Lesson,
  inputs: ExerciseAnswerInput[],
  ctx: LearnerContext,
): Promise<GradedSubmission> {
  const byId = new Map(inputs.map((i) => [i.exerciseId, i]));
  const deterministicResults = new Map<string, ExerciseResult>();
  const openQueue: {
    exercise: Extract<Exercise, { type: "translation" | "open_response" }>;
    userText: string;
  }[] = [];

  for (const ex of lesson.content.exercises) {
    const input = byId.get(ex.id);
    if (ex.type === "translation" || ex.type === "open_response") {
      const userText =
        input && (input.type === "translation" || input.type === "open_response") ? input.text.trim() : "";
      openQueue.push({ exercise: ex, userText });
    } else {
      deterministicResults.set(ex.id, gradeDeterministicExercise(ex, input));
    }
  }

  const openResults = openQueue.length > 0 ? await gradeOpenExercises(openQueue, ctx) : [];
  const openById = new Map(openResults.map((r) => [r.exerciseId, r]));

  const results: ExerciseResult[] = lesson.content.exercises.map((ex) => {
    return (
      deterministicResults.get(ex.id) ??
      openById.get(ex.id) ?? {
        exerciseId: ex.id,
        type: ex.type,
        skill: ex.skill,
        topic: ex.topic,
        correct: false,
        score: 0,
        userAnswer: "",
        expected: "",
        feedback: ex.explanation,
      }
    );
  });

  const totalCount = Math.max(1, results.length);
  const scoreSum = results.reduce((s, r) => s + r.score, 0);
  const score = Math.round((scoreSum / totalCount) * 100);
  const correctCount = results.filter((r) => r.correct).length;
  const passed = score >= PASS_SCORE;

  const weakCounts = new Map<string, number>();
  for (const r of results) {
    if (!r.correct && r.score < 0.8) {
      const key = r.topic || r.skill;
      weakCounts.set(key, (weakCounts.get(key) ?? 0) + 1);
    }
  }
  const weakAreas = Array.from(weakCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 4)
    .map(([k]) => k);

  const summary =
    ctx.profile.uiLocale === "tr"
      ? `${correctCount}/${results.length} doğru (%${score}).`
      : `${correctCount}/${results.length} correct (${score}%).`;

  return { results, score, correctCount, totalCount: results.length, passed, weakAreas, summary };
}
