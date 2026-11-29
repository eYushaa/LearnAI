import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import type {
  ExerciseAnswerRecord,
  Lesson,
  LessonAttempt,
  LessonContent,
} from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapLesson(r: any): Lesson {
  return {
    id: r.id,
    nodeId: r.node_id,
    userId: r.user_id,
    content: r.content as LessonContent,
    source: r.source,
    model: r.model ?? null,
    createdAt: r.created_at,
  };
}

function mapAttempt(r: any): LessonAttempt {
  return {
    id: r.id,
    userId: r.user_id,
    nodeId: r.node_id,
    lessonId: r.lesson_id,
    score: r.score,
    correctCount: r.correct_count,
    totalCount: r.total_count,
    passed: Boolean(r.passed),
    durationSeconds: r.duration_seconds ?? 0,
    weakAreas: r.weak_areas ?? [],
    summary: r.summary ?? "",
    applied: Boolean(r.applied),
    createdAt: r.created_at,
  };
}

function mapAnswer(r: any): ExerciseAnswerRecord {
  return {
    id: r.id,
    attemptId: r.attempt_id,
    userId: r.user_id,
    nodeId: r.node_id,
    exerciseId: r.exercise_id,
    exerciseType: r.exercise_type,
    skill: r.skill,
    topic: r.topic ?? "",
    userAnswer: r.user_answer ?? "",
    isCorrect: Boolean(r.is_correct),
    score: Number(r.score ?? 0),
    feedback: r.feedback ?? "",
    createdAt: r.created_at,
  };
}

export async function getLessonByNode(db: Db, nodeId: string): Promise<Lesson | null> {
  if (db.mode === "memory") {
    return db.store.lessons.find((l) => l.nodeId === nodeId && l.userId === db.userId) ?? null;
  }
  const { data, error } = await db.sb
    .from("lessons")
    .select("*")
    .eq("node_id", nodeId)
    .eq("user_id", db.userId)
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new DbError("lesson.get", error);
  }
  return data ? mapLesson(data) : null;
}

export async function createLesson(
  db: Db,
  input: { nodeId: string; content: LessonContent; source: "ai" | "demo"; model: string | null },
): Promise<Lesson> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const existing = db.store.lessons.find((l) => l.nodeId === input.nodeId && l.userId === db.userId);
    if (existing) return existing;
    const lesson: Lesson = {
      id: crypto.randomUUID(),
      nodeId: input.nodeId,
      userId: db.userId,
      content: input.content,
      source: input.source,
      model: input.model,
      createdAt: now,
    };
    db.store.lessons.push(lesson);
    touchMemory(db);
    return lesson;
  }

  const { data, error } = await db.sb
    .from("lessons")
    .insert({
      node_id: input.nodeId,
      user_id: db.userId,
      content: input.content,
      source: input.source,
      model: input.model,
    })
    .select("*")
    .single();
  if (error) {
    if (error.code === "23505") {
      const existing = await getLessonByNode(db, input.nodeId);
      if (existing) return existing;
    }
    throw new DbError("lesson.insert", error);
  }
  return mapLesson(data);
}

export async function createAttempt(
  db: Db,
  input: Omit<LessonAttempt, "id" | "userId" | "createdAt" | "applied">,
): Promise<LessonAttempt> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const attempt: LessonAttempt = {
      ...input,
      id: crypto.randomUUID(),
      userId: db.userId,
      applied: false,
      createdAt: now,
    };
    db.store.attempts.push(attempt);
    touchMemory(db);
    return attempt;
  }
  const { data, error } = await db.sb
    .from("lesson_attempts")
    .insert({
      user_id: db.userId,
      node_id: input.nodeId,
      lesson_id: input.lessonId,
      score: input.score,
      correct_count: input.correctCount,
      total_count: input.totalCount,
      passed: input.passed,
      duration_seconds: input.durationSeconds,
      weak_areas: input.weakAreas,
      summary: input.summary,
      applied: false,
    })
    .select("*")
    .single();
  if (error) throw new DbError("attempt.insert", error);
  return mapAttempt(data);
}

export async function getAttempt(db: Db, attemptId: string): Promise<LessonAttempt | null> {
  if (db.mode === "memory") {
    return db.store.attempts.find((a) => a.id === attemptId && a.userId === db.userId) ?? null;
  }
  const { data, error } = await db.sb
    .from("lesson_attempts")
    .select("*")
    .eq("id", attemptId)
    .eq("user_id", db.userId)
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new DbError("attempt.get", error);
  }
  return data ? mapAttempt(data) : null;
}

export async function markAttemptApplied(db: Db, attemptId: string): Promise<void> {
  if (db.mode === "memory") {
    const a = db.store.attempts.find((x) => x.id === attemptId && x.userId === db.userId);
    if (a) a.applied = true;
    touchMemory(db);
    return;
  }
  const { error } = await db
    .sb
    .from("lesson_attempts")
    .update({ applied: true })
    .eq("id", attemptId)
    .eq("user_id", db.userId);
  if (error) throw new DbError("attempt.apply", error);
}

export async function listAttempts(db: Db, opts: { nodeId?: string; limit?: number } = {}): Promise<LessonAttempt[]> {
  const limit = opts.limit ?? 50;
  if (db.mode === "memory") {
    return db.store.attempts
      .filter((a) => a.userId === db.userId && (!opts.nodeId || a.nodeId === opts.nodeId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  let q = db.sb
    .from("lesson_attempts")
    .select("*")
    .eq("user_id", db.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (opts.nodeId) q = q.eq("node_id", opts.nodeId);
  const { data, error } = await q;
  if (error) throw new DbError("attempts.list", error);
  return (data ?? []).map(mapAttempt);
}

export async function saveExerciseAnswers(
  db: Db,
  rows: Omit<ExerciseAnswerRecord, "id" | "userId" | "createdAt">[],
): Promise<void> {
  if (rows.length === 0) return;
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    for (const r of rows) {
      db.store.answers.push({ ...r, id: crypto.randomUUID(), userId: db.userId, createdAt: now });
    }
    touchMemory(db);
    return;
  }
  const { error } = await db.sb.from("exercise_answers").insert(
    rows.map((r) => ({
      attempt_id: r.attemptId,
      user_id: db.userId,
      node_id: r.nodeId,
      exercise_id: r.exerciseId,
      exercise_type: r.exerciseType,
      skill: r.skill,
      topic: r.topic,
      user_answer: r.userAnswer,
      is_correct: r.isCorrect,
      score: r.score,
      feedback: r.feedback,
    })),
  );
  if (error) throw new DbError("answers.insert", error);
}

export async function listRecentExerciseAnswers(db: Db, limit = 100): Promise<ExerciseAnswerRecord[]> {
  if (db.mode === "memory") {
    return db.store.answers
      .filter((a) => a.userId === db.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, limit);
  }
  const { data, error } = await db.sb
    .from("exercise_answers")
    .select("*")
    .eq("user_id", db.userId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new DbError("answers.list", error);
  return (data ?? []).map(mapAnswer);
}
