import "server-only";
import type { LearnerContext } from "@/lib/db/profile";
import type { NodeInput } from "@/lib/db/curriculum";
import { isAIConfigured } from "./config";
import { generateStructured } from "./client";
import {
  CurriculumOutlineSchema,
  CurriculumOutputSchema,
  CurriculumStageUnitsSchema,
  CurriculumUpdateOutputSchema,
  type CurriculumOutline,
} from "./schemas";
import {
  curriculumOutlinePrompt,
  curriculumPrompt,
  curriculumStagePrompt,
  curriculumUpdatePrompt,
} from "./prompts";
import { mergeCurriculumUpdate, normalizeCurriculumNodes, type RawCurriculumNode } from "@/lib/services/progression";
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

function buildDemoOutlineAndStages(ctx: LearnerContext): {
  outline: CurriculumOutline;
  byStage: Map<string, RawCurriculumNode[]>;
} {
  const demo = buildDemoCurriculum(ctx);
  const byStage = new Map<string, RawCurriculumNode[]>();
  for (const node of demo.nodes) {
    const list = byStage.get(node.stageKey) ?? [];
    list.push(node);
    byStage.set(node.stageKey, list);
  }
  const stages = Array.from(byStage.entries())
    .slice(0, 4)
    .map(([stageKey, list]) => ({
      stageKey,
      stageTitle: list[0]!.stageTitle,
      focus: list.map((n) => n.title).slice(0, 3).join(", "),
      difficulty: list[0]!.difficulty,
      branchHint: list[0]!.branchTitle,
    }));

  return {
    outline: {
      title: demo.title,
      description: demo.description,
      startingLevel: demo.startingLevel,
      targetLevel: demo.targetLevel,
      estimatedDays: demo.estimatedDays,
      stages,
    },
    byStage,
  };
}

export async function generateCurriculumOutline(
  ctx: LearnerContext,
): Promise<{ outline: CurriculumOutline; source: "ai" | "demo"; model: string | null }> {
  if (!(await isAIConfigured())) {
    const { outline } = buildDemoOutlineAndStages(ctx);
    return { outline, source: "demo", model: null };
  }

  const { data, model } = await generateStructured({
    operation: "curriculum.plan",
    messages: curriculumOutlinePrompt(ctx),
    schema: CurriculumOutlineSchema,
    maxTokens: 1000,
    totalBudgetMs: 45000,
  });

  return { outline: data, source: "ai", model };
}

export async function generateCurriculumStage(
  ctx: LearnerContext,
  outline: CurriculumOutline,
  stageIndex: number,
  previousNodes: { key: string; title: string; stageKey: string; branchKey: string }[],
): Promise<{ nodes: RawCurriculumNode[]; source: "ai" | "demo"; model: string | null }> {
  const stage = outline.stages[stageIndex];
  if (!stage) {
    throw new Error(`Invalid stageIndex ${stageIndex}`);
  }

  if (!(await isAIConfigured())) {
    const { byStage } = buildDemoOutlineAndStages(ctx);
    const allStageLists = Array.from(byStage.values());
    const matched = byStage.get(stage.stageKey) ?? allStageLists[stageIndex] ?? [];
    const nodes = matched.map((n) => ({
      ...n,
      stageKey: stage.stageKey,
      stageTitle: stage.stageTitle,
    }));
    return { nodes, source: "demo", model: null };
  }

  const { data, model } = await generateStructured({
    operation: `curriculum.stage_${stageIndex + 1}`,
    messages: curriculumStagePrompt(ctx, outline, stageIndex, previousNodes),
    schema: CurriculumStageUnitsSchema,
    maxTokens: 1800,
    totalBudgetMs: 45000,
  });

  const nodes: RawCurriculumNode[] = data.nodes.map((n, idx) => ({
    ...n,
    key: n.key || `s${stageIndex + 1}_unit_${idx + 1}`,
    stageKey: stage.stageKey,
    stageTitle: stage.stageTitle,
    order: previousNodes.length + idx + 1,
  }));

  return { nodes, source: "ai", model };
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
