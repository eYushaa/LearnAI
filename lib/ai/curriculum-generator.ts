import "server-only";
import type { LearnerContext } from "@/lib/db/profile";
import type { NodeInput } from "@/lib/db/curriculum";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import { CurriculumOutputSchema, CurriculumUpdateOutputSchema } from "./schemas";
import { curriculumPrompt, curriculumUpdatePrompt } from "./prompts";
import { mergeCurriculumUpdate, normalizeCurriculumNodes } from "@/lib/services/progression";
import { buildDemoCurriculum, buildDemoCurriculumUpdate } from "@/lib/demo/generators";
import type { CefrLevel, LearningNode, NodeProgress } from "@/lib/types";

export interface GeneratedCurriculum {
  title: string;
  description: string;
  startingLevel: CefrLevel;
  targetLevel: CefrLevel;
  estimatedDays: number;
  nodes: NodeInput[];
  source: "ai" | "demo";
  snapshot: unknown;
}

export async function generateCurriculum(ctx: LearnerContext): Promise<GeneratedCurriculum> {
  if (!(await isAIConfigured())) {
    const demo = buildDemoCurriculum(ctx);
    const nodes = normalizeCurriculumNodes(demo.nodes, 1);
    return {
      title: demo.title,
      description: demo.description,
      startingLevel: demo.startingLevel,
      targetLevel: demo.targetLevel,
      estimatedDays: demo.estimatedDays,
      nodes,
      source: "demo",
      snapshot: { ...demo, nodes },
    };
  }

  const { data } = await generateStructured({
    operation: "curriculum.generate",
    messages: curriculumPrompt(ctx),
    schema: CurriculumOutputSchema,
    maxTokens: 4096,
  });

  const nodes = normalizeCurriculumNodes(data.nodes, 1);
  return {
    title: data.title,
    description: data.description,
    startingLevel: data.startingLevel,
    targetLevel: data.targetLevel,
    estimatedDays: data.estimatedDays,
    nodes,
    source: "ai",
    snapshot: { title: data.title, description: data.description, nodes },
  };
}

export async function generateCurriculumUpdate(
  ctx: LearnerContext,
  existingNodes: LearningNode[],
  progress: NodeProgress[],
  nextVersion: number,
  note: string,
): Promise<{
  reason: string;
  nodes: NodeInput[];
  meta: { title?: string; description?: string; estimatedDays?: number };
  snapshot: unknown;
  source: "ai" | "demo";
}> {
  if (!(await isAIConfigured())) {
    const demo = buildDemoCurriculumUpdate(existingNodes, ctx, note);
    const nodes = mergeCurriculumUpdate(existingNodes, progress, demo.nodes, nextVersion);
    return {
      reason: demo.reason,
      nodes,
      meta: {},
      snapshot: { reason: demo.reason, nodes },
      source: "demo",
    };
  }

  const { data } = await generateStructured({
    operation: "curriculum.update",
    messages: curriculumUpdatePrompt(ctx, existingNodes, progress, note),
    schema: CurriculumUpdateOutputSchema,
    maxTokens: 3500,
  });

  const nodes = mergeCurriculumUpdate(existingNodes, progress, data.nodes, nextVersion);
  return {
    reason: data.reason,
    nodes,
    meta: {
      title: data.title,
      description: data.description,
      estimatedDays: data.estimatedDays,
    },
    snapshot: { reason: data.reason, nodes },
    source: "ai",
  };
}
