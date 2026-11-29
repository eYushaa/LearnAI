import type { NodeInput } from "@/lib/db/curriculum";
import type {
  CefrLevel,
  LearningNode,
  LessonType,
  NodeProgress,
  NodeStatus,
  NodeType,
  NodeWithState,
  PathProgressSummary,
} from "@/lib/types";
import { CEFR_LEVELS } from "../types.ts";

export interface RawCurriculumNode {
  key: string;
  stageKey: string;
  stageTitle: string;
  branchKey: string;
  branchTitle: string;
  title: string;
  description: string;
  type: NodeType;
  lessonType: LessonType;
  category: string;
  difficulty: CefrLevel;
  order: number;
  dependencies: string[];
  objectives: string[];
  estimatedMinutes: number;
}

function slugKey(raw: string, fallback: string): string {
  const cleaned = raw
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64);
  return cleaned || fallback;
}

/**
 * Normalizes AI-generated curriculum nodes on the backend:
 * 1. Enforces unique, stable keys.
 * 2. Drops unknown dependency references and breaks any cycles (guarantees a valid DAG).
 * 3. Computes deterministic (positionX, positionY) coordinates grouped by stage & branch,
 *    so the React Flow tree always has clean, non-overlapping geometry.
 */
export function normalizeCurriculumNodes(rawNodes: RawCurriculumNode[], addedInVersion = 1): NodeInput[] {
  const seenKeys = new Set<string>();
  const keyMap = new Map<string, string>();

  const staged = rawNodes
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((n, idx) => {
      let key = slugKey(n.key, `unit_${idx + 1}`);
      if (seenKeys.has(key)) {
        let suffix = 2;
        while (seenKeys.has(`${key}_${suffix}`)) suffix++;
        key = `${key}_${suffix}`.slice(0, 72);
      }
      seenKeys.add(key);
      keyMap.set(n.key, key);
      return {
        ...n,
        key,
        stageKey: slugKey(n.stageKey, "stage_1"),
        branchKey: slugKey(n.branchKey, "main"),
        order: idx + 1,
      };
    });

  // Remove self-edges, unknown references, and cycles using DFS state tracking.
  const validKeys = new Set(staged.map((n) => n.key));
  const depsByKey = new Map<string, string[]>();
  for (const n of staged) {
    const mapped = n.dependencies
      .map((d) => keyMap.get(d) ?? slugKey(d, ""))
      .filter((d) => d && d !== n.key && validKeys.has(d));
    depsByKey.set(n.key, Array.from(new Set(mapped)));
  }

  // Topological cycle breaking: keep edges pointing to nodes that don't create a cycle.
  const visiting = new Set<string>();
  const visited = new Set<string>();
  const safeDeps = new Map<string, string[]>();

  function dfs(k: string) {
    if (visited.has(k)) return;
    visiting.add(k);
    const kept: string[] = [];
    for (const dep of depsByKey.get(k) ?? []) {
      if (visiting.has(dep)) continue; // cycle edge -> drop
      if (!visited.has(dep)) dfs(dep);
      kept.push(dep);
    }
    visiting.delete(k);
    visited.add(k);
    safeDeps.set(k, kept);
  }
  for (const n of staged) dfs(n.key);

  // Ensure nodes after the first root have at least one prerequisite if completely disconnected
  // within the same stage, unless they intentionally branch from a prior node.
  const stageOrder = new Map<string, number>();
  for (const n of staged) {
    if (!stageOrder.has(n.stageKey)) stageOrder.set(n.stageKey, stageOrder.size);
  }

  // Compute topological depth (layer) for clean top-to-bottom progression.
  const layerOf = new Map<string, number>();
  function getLayer(k: string): number {
    const hit = layerOf.get(k);
    if (hit !== undefined) return hit;
    const deps = safeDeps.get(k) ?? [];
    const layer = deps.length === 0 ? 0 : Math.max(...deps.map(getLayer)) + 1;
    layerOf.set(k, layer);
    return layer;
  }
  for (const n of staged) getLayer(n.key);

  // Group nodes by layer and order branches horizontally around X = 0.
  const byLayer = new Map<number, typeof staged>();
  for (const n of staged) {
    const l = layerOf.get(n.key) ?? 0;
    const list = byLayer.get(l) ?? [];
    list.push(n);
    byLayer.set(l, list);
  }

  const X_GAP = 270;
  const Y_GAP = 165;
  const positions = new Map<string, { x: number; y: number }>();

  for (const [layer, group] of byLayer.entries()) {
    group.sort((a, b) => a.branchKey.localeCompare(b.branchKey) || a.order - b.order);
    const totalWidth = (group.length - 1) * X_GAP;
    group.forEach((node, idx) => {
      positions.set(node.key, {
        x: Math.round(idx * X_GAP - totalWidth / 2),
        y: layer * Y_GAP,
      });
    });
  }

  return staged.map((n) => {
    const pos = positions.get(n.key) ?? { x: 0, y: 0 };
    return {
      key: n.key,
      stageKey: n.stageKey,
      stageTitle: n.stageTitle.trim() || "Stage",
      branchKey: n.branchKey,
      branchTitle: n.branchTitle.trim() || "Branch",
      title: n.title.trim(),
      description: n.description.trim(),
      type: n.type,
      lessonType: n.lessonType,
      category: n.category.trim() || "general",
      difficulty: n.difficulty,
      order: n.order,
      positionX: pos.x,
      positionY: pos.y,
      dependencies: safeDeps.get(n.key) ?? [],
      objectives: n.objectives.slice(0, 6),
      estimatedMinutes: Math.max(5, Math.min(90, Math.round(n.estimatedMinutes || 12))),
      addedInVersion,
    };
  });
}

/**
 * Computes authoritative node status (`locked | available | in_progress | completed`),
 * missing prerequisite titles, and overall path progress summary.
 */
export function computeNodeStates(
  nodes: LearningNode[],
  progressRows: NodeProgress[],
  fallbackLevel: CefrLevel = "A1",
): { nodes: NodeWithState[]; summary: PathProgressSummary } {
  const progressByNode = new Map(progressRows.map((p) => [p.nodeId, p]));
  const nodeByKey = new Map(nodes.map((n) => [n.key, n]));

  const isCompletedKey = (key: string) => {
    const target = nodeByKey.get(key);
    if (!target) return true;
    return progressByNode.get(target.id)?.status === "completed";
  };

  const enriched: NodeWithState[] = nodes
    .slice()
    .sort((a, b) => a.order - b.order)
    .map((node) => {
      const prog = progressByNode.get(node.id);
      const missingKeys = node.dependencies.filter((depKey) => !isCompletedKey(depKey));
      const missingTitles = missingKeys.map((k) => nodeByKey.get(k)?.title ?? k);

      let status: NodeStatus;
      if (prog?.status === "completed") {
        status = "completed";
      } else if (missingKeys.length > 0) {
        status = "locked";
      } else if (prog?.status === "in_progress") {
        status = "in_progress";
      } else {
        status = "available";
      }

      return {
        ...node,
        status,
        bestScore: prog ? prog.bestScore : null,
        attempts: prog ? prog.attempts : 0,
        missingPrerequisites: missingTitles,
      };
    });

  const completed = enriched.filter((n) => n.status === "completed");
  const inProgress = enriched.filter((n) => n.status === "in_progress");
  const available = enriched.filter((n) => n.status === "available");
  const totalNodes = enriched.length;
  const percent = totalNodes > 0 ? Math.round((completed.length / totalNodes) * 100) : 0;
  const remainingMinutes = enriched
    .filter((n) => n.status !== "completed")
    .reduce((sum, n) => sum + n.estimatedMinutes, 0);

  // Current level advances to the highest difficulty among completed or in-progress nodes.
  let levelIdx = CEFR_LEVELS.indexOf(fallbackLevel);
  for (const n of [...completed, ...inProgress]) {
    const idx = CEFR_LEVELS.indexOf(n.difficulty);
    if (idx > levelIdx) levelIdx = idx;
  }
  const currentLevel = CEFR_LEVELS[Math.max(0, levelIdx)] ?? fallbackLevel;
  const nextNode = inProgress[0] ?? available[0] ?? null;

  return {
    nodes: enriched,
    summary: {
      totalNodes,
      completedNodes: completed.length,
      inProgressNodes: inProgress.length,
      availableNodes: available.length,
      percent,
      remainingMinutes,
      currentLevel,
      nextNode,
    },
  };
}

/**
 * Merges an AI-proposed curriculum update into an existing curriculum while
 * strictly preserving all completed and in-progress nodes (never deleted or reset).
 */
export function mergeCurriculumUpdate(
  existingNodes: LearningNode[],
  existingProgress: NodeProgress[],
  incomingRaw: RawCurriculumNode[],
  nextVersion: number,
): NodeInput[] {
  const progByNode = new Map(existingProgress.map((p) => [p.nodeId, p]));
  const protectedKeys = new Set(
    existingNodes
      .filter((n) => {
        const st = progByNode.get(n.id)?.status;
        return st === "completed" || st === "in_progress";
      })
      .map((n) => n.key),
  );

  const existingByKey = new Map(existingNodes.map((n) => [n.key, n]));
  const combined = new Map<string, RawCurriculumNode & { addedInVersion: number }>();

  // Keep every existing node as baseline; protected nodes cannot be overwritten.
  for (const n of existingNodes) {
    combined.set(n.key, {
      key: n.key,
      stageKey: n.stageKey,
      stageTitle: n.stageTitle,
      branchKey: n.branchKey,
      branchTitle: n.branchTitle,
      title: n.title,
      description: n.description,
      type: n.type,
      lessonType: n.lessonType,
      category: n.category,
      difficulty: n.difficulty,
      order: n.order,
      dependencies: n.dependencies,
      objectives: n.objectives,
      estimatedMinutes: n.estimatedMinutes,
      addedInVersion: n.addedInVersion,
    });
  }

  let nextOrder = existingNodes.reduce((m, n) => Math.max(m, n.order), 0);
  for (const inc of incomingRaw) {
    const key = slugKey(inc.key, `unit_${nextOrder + 1}`);
    if (protectedKeys.has(key)) {
      // Never mutate completed or in-progress nodes.
      continue;
    }
    const prev = existingByKey.get(key);
    combined.set(key, {
      ...inc,
      key,
      order: prev ? prev.order : ++nextOrder,
      addedInVersion: prev ? prev.addedInVersion : nextVersion,
    });
  }

  const normalized = normalizeCurriculumNodes(Array.from(combined.values()), nextVersion);
  return normalized.map((n) => {
    const prev = existingByKey.get(n.key);
    return prev ? { ...n, addedInVersion: prev.addedInVersion } : n;
  });
}
