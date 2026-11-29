import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import type { ActivityKind, LearningActivity, UserStreak } from "@/lib/types";
import { dayDiff, nextStreak } from "@/lib/services/streak-pure";

export { nextStreak };

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

export function utcDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function mapActivity(r: any): LearningActivity {
  return {
    id: r.id,
    userId: r.user_id,
    kind: r.kind,
    minutes: Number(r.minutes ?? 0),
    refId: r.ref_id ?? null,
    label: r.label ?? "",
    occurredAt: r.occurred_at,
    day: r.day,
  };
}

export async function getStreak(db: Db): Promise<UserStreak> {
  const empty: UserStreak = { userId: db.userId, current: 0, longest: 0, lastActiveDay: null };
  let s: UserStreak;
  if (db.mode === "memory") {
    s = db.store.streaks.find((x) => x.userId === db.userId) ?? empty;
  } else {
    const { data, error } = await db.sb.from("user_streaks").select("*").eq("user_id", db.userId).maybeSingle();
    if (error) throw new DbError("streak.get", error);
    s = data ? { userId: db.userId, current: data.current, longest: data.longest, lastActiveDay: data.last_active_day } : empty;
  }
  // A streak is broken if the last active day is before yesterday.
  if (s.lastActiveDay && dayDiff(utcDay(), s.lastActiveDay) > 1) return { ...s, current: 0 };
  return s;
}

/**
 * Records a learning activity and advances the daily streak.
 * Minutes are server-estimated by the caller (never trusted from the client).
 */
export async function logActivity(
  db: Db,
  input: { kind: ActivityKind; minutes: number; refId?: string | null; label?: string },
): Promise<void> {
  const now = new Date();
  const day = utcDay(now);
  const minutes = Math.max(0, Math.min(180, Math.round(input.minutes * 10) / 10));

  if (db.mode === "memory") {
    db.store.activity.push({
      id: crypto.randomUUID(),
      userId: db.userId,
      kind: input.kind,
      minutes,
      refId: input.refId ?? null,
      label: (input.label ?? "").slice(0, 200),
      occurredAt: now.toISOString(),
      day,
    });
    const prev = db.store.streaks.find((x) => x.userId === db.userId);
    const next = nextStreak(prev ?? { current: 0, longest: 0, lastActiveDay: null }, day);
    if (prev) Object.assign(prev, next);
    else db.store.streaks.push({ userId: db.userId, ...next });
    touchMemory(db);
    return;
  }

  const { error } = await db.sb.from("learning_activity").insert({
    user_id: db.userId,
    kind: input.kind,
    minutes,
    ref_id: input.refId ?? null,
    label: (input.label ?? "").slice(0, 200),
    occurred_at: now.toISOString(),
    day,
  });
  if (error) throw new DbError("activity.insert", error);

  const { data: prevRow } = await db.sb.from("user_streaks").select("*").eq("user_id", db.userId).maybeSingle();
  const next = nextStreak(
    prevRow
      ? { current: prevRow.current, longest: prevRow.longest, lastActiveDay: prevRow.last_active_day }
      : { current: 0, longest: 0, lastActiveDay: null },
    day,
  );
  const { error: sErr } = await db.sb
    .from("user_streaks")
    .upsert({ user_id: db.userId, current: next.current, longest: next.longest, last_active_day: next.lastActiveDay }, { onConflict: "user_id" });
  if (sErr) throw new DbError("streak.upsert", sErr);
}

export async function listActivity(db: Db, opts: { sinceDay?: string; limit?: number } = {}): Promise<LearningActivity[]> {
  const limit = opts.limit ?? 500;
  if (db.mode === "memory") {
    return db.store.activity
      .filter((a) => a.userId === db.userId && (!opts.sinceDay || a.day >= opts.sinceDay))
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
      .slice(0, limit);
  }
  let q = db.sb.from("learning_activity").select("*").eq("user_id", db.userId).order("occurred_at", { ascending: false }).limit(limit);
  if (opts.sinceDay) q = q.gte("day", opts.sinceDay);
  const { data, error } = await q;
  if (error) throw new DbError("activity.list", error);
  return (data ?? []).map(mapActivity);
}

/** Total minutes ever recorded (for analytics). */
export async function totalStudyMinutes(db: Db): Promise<number> {
  if (db.mode === "memory") {
    return db.store.activity.filter((a) => a.userId === db.userId).reduce((s, a) => s + a.minutes, 0);
  }
  const { data, error } = await db.sb.from("learning_activity").select("minutes").eq("user_id", db.userId).limit(10000);
  if (error) throw new DbError("activity.total", error);
  return (data ?? []).reduce((s: number, r: any) => s + Number(r.minutes ?? 0), 0);
}
