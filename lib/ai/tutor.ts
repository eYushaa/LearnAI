import "server-only";
import type { Db } from "@/lib/auth/session";
import type { LearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { listRecentExerciseAnswers } from "@/lib/db/lessons";
import { listVocabulary } from "@/lib/db/vocabulary";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { TutorReplySchema } from "./schemas";
import { tutorPrompt } from "./prompts";
import { buildDemoTutorReply } from "@/lib/demo/generators";
import type { TutorMessageMeta, TutorMode } from "@/lib/types";

export async function generateTutorTurn(
  db: Db,
  ctx: LearnerContext,
  mode: TutorMode,
  history: { role: "user" | "assistant"; content: string }[],
  userMessage: string,
): Promise<{ reply: string; meta: TutorMessageMeta }> {
  if (!(await isAIConfigured())) {
    return buildDemoTutorReply(userMessage, mode, ctx);
  }

  const [path, recentAnswers, vocab] = await Promise.all([
    getActivePath(db),
    listRecentExerciseAnswers(db, 40),
    listVocabulary(db, { limit: 30 }),
  ]);

  let recentLessons: string[] = [];
  if (path) {
    const nodes = await getNodes(db, path.id);
    const prog = await getProgress(
      db,
      nodes.map((n) => n.id),
    );
    const completedIds = new Set(prog.filter((p) => p.status === "completed").map((p) => p.nodeId));
    recentLessons = nodes
      .filter((n) => completedIds.has(n.id))
      .slice(-5)
      .map((n) => n.title);
  }

  const weakMap = new Map<string, number>();
  for (const a of recentAnswers) {
    if (!a.isCorrect && a.topic) weakMap.set(a.topic, (weakMap.get(a.topic) ?? 0) + 1);
  }
  const weakAreas = Array.from(weakMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([t]) => t);

  const learnedVocab = vocab.map((v) => v.term);

  const { data } = await generateStructured({
    operation: "tutor.chat",
    messages: tutorPrompt({
      ctx,
      mode,
      history,
      userMessage,
      recentLessons,
      weakAreas,
      learnedVocab,
    }),
    schema: TutorReplySchema,
    maxTokens: 2048,
  });

  return {
    reply: data.reply,
    meta: {
      source: "ai",
      corrections: data.corrections,
      vocabulary: data.vocabulary,
      followUps: data.followUps,
    },
  };
}
