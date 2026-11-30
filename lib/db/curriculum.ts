import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { deterministicUuid } from "@/lib/auth/demo-token";
import { ApiError, DbError } from "@/lib/api/http";
import type {
  CurriculumVersion,
  GenerationJob,
  LearningNode,
  LearningPath,
  NodeProgress,
} from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapPath(r: any): LearningPath {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.title,
    description: r.description,
    nativeLanguage: r.native_language,
    targetLanguage: r.target_language,
    startingLevel: r.starting_level,
    targetLevel: r.target_level,
    estimatedDays: r.estimated_days,
    currentVersion: r.current_version,
    status: r.status,
    source: r.source,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapNode(r: any): LearningNode {
  return {
    id: r.id,
    pathId: r.path_id,
    userId: r.user_id,
    key: r.key,
    stageKey: r.stage_key,
    stageTitle: r.stage_title,
    branchKey: r.branch_key,
    branchTitle: r.branch_title,
    title: r.title,
    description: r.description,
    type: r.type,
    lessonType: r.lesson_type,
    category: r.category,
    difficulty: r.difficulty,
    order: r.sort_order,
    positionX: r.position_x,
    positionY: r.position_y,
    dependencies: r.dependencies ?? [],
    objectives: r.objectives ?? [],
    estimatedMinutes: r.estimated_minutes,
    addedInVersion: r.added_in_version,
    createdAt: r.created_at,
  };
}

function nodeToRow(n: NodeInput, pathId: string, userId: string) {
  return {
    path_id: pathId,
    user_id: userId,
    key: n.key,
    stage_key: n.stageKey,
    stage_title: n.stageTitle,
    branch_key: n.branchKey,
    branch_title: n.branchTitle,
    title: n.title,
    description: n.description,
    type: n.type,
    lesson_type: n.lessonType,
    category: n.category,
    difficulty: n.difficulty,
    sort_order: n.order,
    position_x: n.positionX,
    position_y: n.positionY,
    dependencies: n.dependencies,
    objectives: n.objectives,
    estimated_minutes: n.estimatedMinutes,
    added_in_version: n.addedInVersion,
  };
}

function mapProgress(r: any): NodeProgress {
  return {
    userId: r.user_id,
    nodeId: r.node_id,
    status: r.status,
    bestScore: r.best_score,
    attempts: r.attempts,
    startedAt: r.started_at,
    completedAt: r.completed_at ?? null,
  };
}

function mapJob(r: any): GenerationJob {
  return {
    id: r.id,
    userId: r.user_id,
    kind: r.kind,
    idempotencyKey: r.idempotency_key,
    status: r.status,
    resultRef: r.result_ref ?? null,
    error: r.error ?? null,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

export type NodeInput = Omit<LearningNode, "id" | "pathId" | "userId" | "createdAt">;
export type PathInput = Omit<LearningPath, "id" | "userId" | "createdAt" | "updatedAt" | "status" | "currentVersion">;

/* ------------------------------- paths ------------------------------- */

export async function getActivePath(db: Db): Promise<LearningPath | null> {
  if (db.mode === "memory") {
    return db.store.paths.find((p) => p.userId === db.userId && p.status === "active") ?? null;
  }
  const { data, error } = await db.sb
    .from("learning_paths")
    .select("*")
    .eq("user_id", db.userId)
    .eq("status", "active")
    .maybeSingle();
  if (error) throw new DbError("path.active", error);
  return data ? mapPath(data) : null;
}

export async function createPathWithNodes(
  db: Db,
  input: { path: PathInput; nodes: NodeInput[]; snapshot: unknown; reason: string },
): Promise<LearningPath> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    if (db.store.paths.some((p) => p.userId === db.userId && p.status === "active")) {
      throw new ApiError("CONFLICT", "An active learning path already exists.");
    }
    const pathId = deterministicUuid(`${db.userId}:path`);
    const path: LearningPath = {
      ...input.path,
      id: pathId,
      userId: db.userId,
      status: "active",
      currentVersion: 1,
      createdAt: now,
      updatedAt: now,
    };
    db.store.paths.push(path);
    for (const n of input.nodes) {
      db.store.nodes.push({
        ...n,
        id: deterministicUuid(`${db.userId}:node:${n.key}`),
        pathId: path.id,
        userId: db.userId,
        createdAt: now,
      });
    }
    db.store.versions.push({
      id: crypto.randomUUID(),
      pathId: path.id,
      userId: db.userId,
      version: 1,
      reason: input.reason,
      snapshot: input.snapshot,
      createdAt: now,
    });
    touchMemory(db);
    return path;
  }

  const p = input.path;
  const { data: pathRow, error } = await db.sb
    .from("learning_paths")
    .insert({
      user_id: db.userId,
      title: p.title,
      description: p.description,
      native_language: p.nativeLanguage,
      target_language: p.targetLanguage,
      starting_level: p.startingLevel,
      target_level: p.targetLevel,
      estimated_days: p.estimatedDays,
      source: p.source,
      current_version: 1,
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") throw new ApiError("CONFLICT", "An active learning path already exists.");
    throw new DbError("path.insert", error);
  }
  const path = mapPath(pathRow);
  const { error: nErr } = await db.sb.from("learning_nodes").insert(input.nodes.map((n) => nodeToRow(n, path.id, db.userId)));
  if (nErr) {
    // Roll back the half-created path so a retry can succeed.
    await db.sb.from("learning_paths").delete().eq("id", path.id);
    throw new DbError("nodes.insert", nErr);
  }
  const { error: vErr } = await db.sb.from("curriculum_versions").insert({
    path_id: path.id,
    user_id: db.userId,
    version: 1,
    reason: input.reason,
    snapshot: input.snapshot,
  });
  if (vErr) throw new DbError("version.insert", vErr);
  return path;
}

/** Archives a path (used only on explicit "start over" by the user). */
export async function archivePath(db: Db, pathId: string): Promise<void> {
  if (db.mode === "memory") {
    const p = db.store.paths.find((x) => x.id === pathId && x.userId === db.userId);
    if (p) {
      p.status = "archived";
      p.updatedAt = new Date().toISOString();
    }
    touchMemory(db);
    return;
  }
  const { error } = await db.sb.from("learning_paths").update({ status: "archived" }).eq("id", pathId).eq("user_id", db.userId);
  if (error) throw new DbError("path.archive", error);
}

/**
 * Applies a curriculum update: upserts nodes by (path, key) and records a new
 * version. Callers are responsible for guaranteeing completed nodes are kept.
 */
export async function applyCurriculumUpdate(
  db: Db,
  input: { path: LearningPath; nodes: NodeInput[]; snapshot: unknown; reason: string; meta?: Partial<Pick<LearningPath, "title" | "description" | "estimatedDays" | "targetLevel">> },
): Promise<LearningPath> {
  const version = input.path.currentVersion + 1;
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const path = db.store.paths.find((p) => p.id === input.path.id && p.userId === db.userId);
    if (!path) throw new ApiError("NOT_FOUND", "Learning path not found.");
    for (const n of input.nodes) {
      const existing = db.store.nodes.find((x) => x.pathId === path.id && x.key === n.key);
      if (existing) Object.assign(existing, n, { addedInVersion: existing.addedInVersion });
      else db.store.nodes.push({ ...n, id: crypto.randomUUID(), pathId: path.id, userId: db.userId, createdAt: now });
    }
    Object.assign(path, input.meta ?? {}, { currentVersion: version, updatedAt: now });
    db.store.versions.push({
      id: crypto.randomUUID(),
      pathId: path.id,
      userId: db.userId,
      version,
      reason: input.reason,
      snapshot: input.snapshot,
      createdAt: now,
    });
    touchMemory(db);
    return path;
  }

  const { error: nErr } = await db.sb
    .from("learning_nodes")
    .upsert(input.nodes.map((n) => nodeToRow(n, input.path.id, db.userId)), { onConflict: "path_id,key" });
  if (nErr) throw new DbError("nodes.upsert", nErr);
  const { error: vErr } = await db.sb.from("curriculum_versions").insert({
    path_id: input.path.id,
    user_id: db.userId,
    version,
    reason: input.reason,
    snapshot: input.snapshot,
  });
  if (vErr) {
    if (vErr.code === "23505") throw new ApiError("CONFLICT", "The learning path was updated concurrently.");
    throw new DbError("version.insert", vErr);
  }
  const meta = input.meta ?? {};
  const { data, error } = await db.sb
    .from("learning_paths")
    .update({
      current_version: version,
      ...(meta.title ? { title: meta.title } : {}),
      ...(meta.description ? { description: meta.description } : {}),
      ...(meta.estimatedDays ? { estimated_days: meta.estimatedDays } : {}),
      ...(meta.targetLevel ? { target_level: meta.targetLevel } : {}),
    })
    .eq("id", input.path.id)
    .select("*")
    .single();
  if (error) throw new DbError("path.bump", error);
  return mapPath(data);
}

export async function listVersions(db: Db, pathId: string): Promise<Omit<CurriculumVersion, "snapshot">[]> {
  if (db.mode === "memory") {
    return db.store.versions
      .filter((v) => v.pathId === pathId && v.userId === db.userId)
      .sort((a, b) => b.version - a.version)
      .map(({ snapshot: _, ...rest }) => {
        void _;
        return rest;
      });
  }
  const { data, error } = await db.sb
    .from("curriculum_versions")
    .select("id,path_id,user_id,version,reason,created_at")
    .eq("path_id", pathId)
    .order("version", { ascending: false });
  if (error) throw new DbError("versions.list", error);
  return (data ?? []).map((r: any) => ({
    id: r.id,
    pathId: r.path_id,
    userId: r.user_id,
    version: r.version,
    reason: r.reason,
    createdAt: r.created_at,
  }));
}

/* ------------------------------- nodes ------------------------------- */

export async function getNodes(db: Db, pathId: string): Promise<LearningNode[]> {
  if (db.mode === "memory") {
    return db.store.nodes.filter((n) => n.pathId === pathId && n.userId === db.userId).sort((a, b) => a.order - b.order);
  }
  const { data, error } = await db.sb.from("learning_nodes").select("*").eq("path_id", pathId).order("sort_order");
  if (error) throw new DbError("nodes.list", error);
  return (data ?? []).map(mapNode);
}

export async function getNode(db: Db, nodeId: string): Promise<LearningNode | null> {
  if (db.mode === "memory") return db.store.nodes.find((n) => n.id === nodeId && n.userId === db.userId) ?? null;
  const { data, error } = await db.sb.from("learning_nodes").select("*").eq("id", nodeId).eq("user_id", db.userId).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // invalid uuid
    throw new DbError("node.get", error);
  }
  return data ? mapNode(data) : null;
}

/* ------------------------------ progress ------------------------------ */

export async function getProgress(db: Db, nodeIds?: string[]): Promise<NodeProgress[]> {
  if (db.mode === "memory") {
    return db.store.progress.filter((p) => p.userId === db.userId && (!nodeIds || nodeIds.includes(p.nodeId)));
  }
  let q = db.sb.from("node_progress").select("*").eq("user_id", db.userId);
  if (nodeIds) {
    if (nodeIds.length === 0) return [];
    q = q.in("node_id", nodeIds);
  }
  const { data, error } = await q;
  if (error) throw new DbError("progress.list", error);
  return (data ?? []).map(mapProgress);
}

export async function upsertProgress(
  db: Db,
  nodeId: string,
  next: Pick<NodeProgress, "status" | "bestScore" | "attempts"> & { completedAt?: string | null },
): Promise<void> {
  if (db.mode === "memory") {
    const existing = db.store.progress.find((p) => p.userId === db.userId && p.nodeId === nodeId);
    if (existing) Object.assign(existing, next, { completedAt: next.completedAt ?? existing.completedAt });
    else
      db.store.progress.push({
        userId: db.userId,
        nodeId,
        startedAt: new Date().toISOString(),
        completedAt: next.completedAt ?? null,
        ...next,
      });
    touchMemory(db);
    return;
  }
  const row: Record<string, unknown> = {
    user_id: db.userId,
    node_id: nodeId,
    status: next.status,
    best_score: next.bestScore,
    attempts: next.attempts,
  };
  if (next.completedAt !== undefined) row.completed_at = next.completedAt;
  const { error } = await db.sb.from("node_progress").upsert(row, { onConflict: "user_id,node_id" });
  if (error) throw new DbError("progress.upsert", error);
}

/* -------------------------------- jobs -------------------------------- */

/**
 * Idempotency: claims (user, kind, key). Returns the existing job if the key
 * was already used, or creates a new pending job.
 */
export async function claimJob(
  db: Db,
  kind: GenerationJob["kind"],
  key: string,
): Promise<{ job: GenerationJob; created: boolean }> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const existing = db.store.jobs.find((j) => j.userId === db.userId && j.kind === kind && j.idempotencyKey === key);
    if (existing) return { job: existing, created: false };
    const job: GenerationJob = {
      id: crypto.randomUUID(),
      userId: db.userId,
      kind,
      idempotencyKey: key,
      status: "pending",
      resultRef: null,
      error: null,
      createdAt: now,
      updatedAt: now,
    };
    db.store.jobs.push(job);
    touchMemory(db);
    return { job, created: true };
  }
  const { data, error } = await db.sb
    .from("generation_jobs")
    .insert({ user_id: db.userId, kind, idempotency_key: key })
    .select("*")
    .single();
  if (!error) return { job: mapJob(data), created: true };
  if (error.code !== "23505") throw new DbError("job.claim", error);
  const { data: existing, error: gErr } = await db.sb
    .from("generation_jobs")
    .select("*")
    .eq("user_id", db.userId)
    .eq("kind", kind)
    .eq("idempotency_key", key)
    .single();
  if (gErr) throw new DbError("job.get", gErr);
  return { job: mapJob(existing), created: false };
}

export async function finishJob(db: Db, jobId: string, result: { status: "succeeded" | "failed"; resultRef?: string; error?: string }) {
  if (db.mode === "memory") {
    const job = db.store.jobs.find((j) => j.id === jobId);
    if (job) Object.assign(job, { status: result.status, resultRef: result.resultRef ?? null, error: result.error ?? null, updatedAt: new Date().toISOString() });
    touchMemory(db);
    return;
  }
  const { error } = await db.sb
    .from("generation_jobs")
    .update({ status: result.status, result_ref: result.resultRef ?? null, error: result.error?.slice(0, 300) ?? null })
    .eq("id", jobId);
  if (error) console.warn(`[jobs] finish failed ${error.code ?? ""}`);
}

/** Lets a failed job be retried with the same key. */
export async function resetJob(db: Db, jobId: string) {
  if (db.mode === "memory") {
    const job = db.store.jobs.find((j) => j.id === jobId);
    if (job) Object.assign(job, { status: "pending", error: null, updatedAt: new Date().toISOString() });
    return;
  }
  await db.sb.from("generation_jobs").update({ status: "pending", error: null }).eq("id", jobId);
}
