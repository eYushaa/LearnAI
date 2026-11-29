import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import type { Recommendation } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapRec(r: any): Recommendation {
  return {
    id: r.id,
    userId: r.user_id,
    kind: r.kind,
    title: r.title,
    description: r.description ?? "",
    href: r.href ?? "/dashboard",
    basis: r.basis ?? "",
    createdAt: r.created_at,
  };
}

export async function listRecommendations(db: Db): Promise<Recommendation[]> {
  if (db.mode === "memory") {
    return db.store.recommendations
      .filter((r) => r.userId === db.userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 6);
  }
  const { data, error } = await db.sb
    .from("recommendations")
    .select("*")
    .eq("user_id", db.userId)
    .order("created_at", { ascending: false })
    .limit(6);
  if (error) throw new DbError("recommendations.list", error);
  return (data ?? []).map(mapRec);
}

export async function replaceRecommendations(
  db: Db,
  items: Omit<Recommendation, "id" | "userId" | "createdAt">[],
): Promise<Recommendation[]> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    db.store.recommendations = db.store.recommendations.filter((r) => r.userId !== db.userId);
    const created = items.map((item) => ({
      ...item,
      id: crypto.randomUUID(),
      userId: db.userId,
      createdAt: now,
    }));
    db.store.recommendations.push(...created);
    touchMemory(db);
    return created;
  }
  const { error: dErr } = await db.sb.from("recommendations").delete().eq("user_id", db.userId);
  if (dErr) throw new DbError("recommendations.clear", dErr);
  if (items.length === 0) return [];
  const { data, error } = await db.sb
    .from("recommendations")
    .insert(
      items.map((item) => ({
        user_id: db.userId,
        kind: item.kind,
        title: item.title,
        description: item.description,
        href: item.href,
        basis: item.basis,
      })),
    )
    .select("*");
  if (error) throw new DbError("recommendations.insert", error);
  return (data ?? []).map(mapRec);
}
