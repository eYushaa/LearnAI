import "server-only";
import type { LearnerContext } from "@/lib/db/profile";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { LessonContentSchema } from "./schemas";
import { lessonPrompt } from "./prompts";
import { buildDemoLesson } from "@/lib/demo/generators";
import type { LearningNode, LessonContent } from "@/lib/types";

export async function generateLessonForNode(
  node: LearningNode,
  ctx: LearnerContext,
  weakAreas: string[],
): Promise<{ content: LessonContent; source: "ai" | "demo"; model: string | null }> {
  if (!(await isAIConfigured())) {
    return {
      content: buildDemoLesson(node, ctx),
      source: "demo",
      model: null,
    };
  }

  const { data, model } = await generateStructured({
    operation: "lesson.generate",
    messages: lessonPrompt(node, ctx, weakAreas),
    schema: LessonContentSchema,
    maxTokens: ctx.preferences?.lessonLength === "detailed" ? 5500 : 4096,
    totalBudgetMs: 55000,
  });

  // Ensure answerIndex is always within bounds of options and IDs are unique.
  const exercises = data.exercises.map((ex, i) => {
    const id = ex.id || `ex_${i + 1}`;
    if (ex.type === "multiple_choice") {
      const safeIndex = Math.max(0, Math.min(ex.options.length - 1, ex.answerIndex));
      return { ...ex, id, answerIndex: safeIndex };
    }
    return { ...ex, id };
  });

  return {
    content: { ...data, exercises },
    source: "ai",
    model,
  };
}
