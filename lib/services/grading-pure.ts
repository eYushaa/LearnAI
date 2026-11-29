import { normalizeAnswer } from "../security/sanitize.ts";
import type {
  Exercise,
  ExerciseAnswerInput,
  ExerciseResult,
  Lesson,
  PublicExercise,
  PublicLesson,
} from "@/lib/types";

/** Deterministic string hash for reproducible shuffling per lesson/exercise. */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: T[], seedStr: string): T[] {
  const arr = items.slice();
  let seed = hashString(seedStr) || 1;
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  // Ensure ordering exercises aren't already in exact solution order when >= 2 unique items.
  if (arr.length >= 2 && arr.every((v, idx) => v === items[idx])) {
    [arr[0], arr[1]] = [arr[1], arr[0]];
  }
  return arr;
}

/** Strips answer keys and explanations before returning a lesson to the client. */
export function toPublicLesson(lesson: Lesson): PublicLesson {
  const exercises: PublicExercise[] = lesson.content.exercises.map((ex) => {
    const base = { id: ex.id, skill: ex.skill, topic: ex.topic, prompt: ex.prompt };
    switch (ex.type) {
      case "multiple_choice":
        return { ...base, type: "multiple_choice", options: ex.options };
      case "fill_blank":
        return { ...base, type: "fill_blank", sentence: ex.sentence, hint: ex.hint };
      case "ordering":
        return { ...base, type: "ordering", tokens: deterministicShuffle(ex.tokens, `${lesson.id}:${ex.id}`) };
      case "matching":
        return {
          ...base,
          type: "matching",
          left: ex.pairs.map((p) => p.left),
          right: deterministicShuffle(
            ex.pairs.map((p) => p.right),
            `${lesson.id}:${ex.id}:r`,
          ),
        };
      case "translation":
        return { ...base, type: "translation", direction: ex.direction, source: ex.source };
      case "open_response":
        return {
          ...base,
          type: "open_response",
          mode: ex.mode,
          context: ex.context,
          minWords: ex.minWords,
        };
    }
  });

  return {
    id: lesson.id,
    nodeId: lesson.nodeId,
    source: lesson.source,
    content: {
      ...lesson.content,
      exercises,
    },
  };
}

/** Grades deterministic exercise types (`multiple_choice`, `fill_blank`, `ordering`, `matching`). */
export function gradeDeterministicExercise(
  ex: Extract<Exercise, { type: "multiple_choice" | "fill_blank" | "ordering" | "matching" }>,
  input: ExerciseAnswerInput | undefined,
): ExerciseResult {
  if (!input || input.type !== ex.type) {
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct: false,
      score: 0,
      userAnswer: "",
      expected: expectedLabel(ex),
      feedback: ex.explanation,
    };
  }

  if (ex.type === "multiple_choice" && input.type === "multiple_choice") {
    const expected = ex.options[ex.answerIndex] ?? ex.options[0] ?? "";
    const correct = normalizeAnswer(input.choice) === normalizeAnswer(expected);
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct,
      score: correct ? 1 : 0,
      userAnswer: input.choice,
      expected,
      feedback: ex.explanation,
    };
  }

  if (ex.type === "fill_blank" && input.type === "fill_blank") {
    const userNorm = normalizeAnswer(input.text);
    const userAscii = normalizeAnswer(input.text, true);
    const correct = ex.answers.some((ans) => {
      const aNorm = normalizeAnswer(ans);
      const aAscii = normalizeAnswer(ans, true);
      return userNorm === aNorm || (aAscii.length > 0 && userAscii === aAscii);
    });
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct,
      score: correct ? 1 : 0,
      userAnswer: input.text,
      expected: ex.answers[0] ?? "",
      feedback: ex.explanation,
    };
  }

  if (ex.type === "ordering" && input.type === "ordering") {
    const expectedSentence = ex.tokens.join(" ");
    const userSentence = input.tokens.join(" ");
    const correct = normalizeAnswer(userSentence) === normalizeAnswer(expectedSentence);
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct,
      score: correct ? 1 : 0,
      userAnswer: userSentence,
      expected: expectedSentence,
      feedback: ex.explanation,
    };
  }

  // matching
  if (ex.type === "matching" && input.type === "matching") {
    const expectedMap = new Map(ex.pairs.map((p) => [normalizeAnswer(p.left), normalizeAnswer(p.right)]));
    let hits = 0;
    for (const pair of input.pairs) {
      const want = expectedMap.get(normalizeAnswer(pair.left));
      if (want && want === normalizeAnswer(pair.right)) hits++;
    }
    const total = Math.max(1, ex.pairs.length);
    const score = Math.round((hits / total) * 100) / 100;
    const correct = hits === ex.pairs.length;
    return {
      exerciseId: ex.id,
      type: ex.type,
      skill: ex.skill,
      topic: ex.topic,
      correct,
      score,
      userAnswer: input.pairs.map((p) => `${p.left} -> ${p.right}`).join("; "),
      expected: ex.pairs.map((p) => `${p.left} -> ${p.right}`).join("; "),
      feedback: ex.explanation,
    };
  }

  return {
    exerciseId: ex.id,
    type: ex.type,
    skill: ex.skill,
    topic: ex.topic,
    correct: false,
    score: 0,
    userAnswer: "",
    expected: expectedLabel(ex),
    feedback: ex.explanation,
  };
}

function expectedLabel(ex: Exercise): string {
  switch (ex.type) {
    case "multiple_choice":
      return ex.options[ex.answerIndex] ?? "";
    case "fill_blank":
      return ex.answers[0] ?? "";
    case "ordering":
      return ex.tokens.join(" ");
    case "matching":
      return ex.pairs.map((p) => `${p.left} -> ${p.right}`).join("; ");
    case "translation":
      return ex.reference;
    case "open_response":
      return ex.sampleAnswer;
  }
}
