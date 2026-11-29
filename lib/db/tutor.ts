import "server-only";
import crypto from "node:crypto";
import type { Db } from "@/lib/auth/session";
import { touchMemory } from "@/lib/auth/session";
import { ApiError, DbError } from "@/lib/api/http";
import type { TutorConversation, TutorMessage, TutorMessageMeta, TutorMode } from "@/lib/types";

/* eslint-disable @typescript-eslint/no-explicit-any -- DB row mappers */

function mapConversation(r: any): TutorConversation {
  return {
    id: r.id,
    userId: r.user_id,
    title: r.title ?? "",
    mode: r.mode,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

function mapMessage(r: any): TutorMessage {
  return {
    id: r.id,
    conversationId: r.conversation_id,
    userId: r.user_id,
    role: r.role,
    content: r.content,
    meta: (r.meta as TutorMessageMeta) ?? null,
    createdAt: r.created_at,
  };
}

export async function listConversations(db: Db, limit = 30): Promise<TutorConversation[]> {
  if (db.mode === "memory") {
    return db.store.conversations
      .filter((c) => c.userId === db.userId)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      .slice(0, limit);
  }
  const { data, error } = await db.sb
    .from("tutor_conversations")
    .select("*")
    .eq("user_id", db.userId)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw new DbError("tutor.conversations.list", error);
  return (data ?? []).map(mapConversation);
}

export async function getConversation(db: Db, id: string): Promise<TutorConversation | null> {
  if (db.mode === "memory") {
    return db.store.conversations.find((c) => c.id === id && c.userId === db.userId) ?? null;
  }
  const { data, error } = await db.sb
    .from("tutor_conversations")
    .select("*")
    .eq("id", id)
    .eq("user_id", db.userId)
    .maybeSingle();
  if (error) {
    if (error.code === "22P02") return null;
    throw new DbError("tutor.conversation.get", error);
  }
  return data ? mapConversation(data) : null;
}

export async function createConversation(db: Db, input: { title: string; mode: TutorMode }): Promise<TutorConversation> {
  const now = new Date().toISOString();
  const title = input.title.trim().slice(0, 80) || "New conversation";
  if (db.mode === "memory") {
    const conv: TutorConversation = {
      id: crypto.randomUUID(),
      userId: db.userId,
      title,
      mode: input.mode,
      createdAt: now,
      updatedAt: now,
    };
    db.store.conversations.push(conv);
    touchMemory(db);
    return conv;
  }
  const { data, error } = await db.sb
    .from("tutor_conversations")
    .insert({ user_id: db.userId, title, mode: input.mode })
    .select("*")
    .single();
  if (error) throw new DbError("tutor.conversation.insert", error);
  return mapConversation(data);
}

export async function deleteConversation(db: Db, id: string): Promise<void> {
  if (db.mode === "memory") {
    const before = db.store.conversations.length;
    db.store.conversations = db.store.conversations.filter((c) => !(c.id === id && c.userId === db.userId));
    db.store.messages = db.store.messages.filter((m) => !(m.conversationId === id && m.userId === db.userId));
    if (db.store.conversations.length === before) throw new ApiError("NOT_FOUND", "Conversation not found.");
    touchMemory(db);
    return;
  }
  const { error } = await db.sb.from("tutor_conversations").delete().eq("id", id).eq("user_id", db.userId);
  if (error) throw new DbError("tutor.conversation.delete", error);
}

export async function listMessages(db: Db, conversationId: string, limit = 60): Promise<TutorMessage[]> {
  if (db.mode === "memory") {
    return db.store.messages
      .filter((m) => m.conversationId === conversationId && m.userId === db.userId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .slice(-limit);
  }
  const { data, error } = await db.sb
    .from("tutor_messages")
    .select("*")
    .eq("conversation_id", conversationId)
    .eq("user_id", db.userId)
    .order("created_at", { ascending: true })
    .limit(limit);
  if (error) throw new DbError("tutor.messages.list", error);
  return (data ?? []).map(mapMessage);
}

export async function createMessage(
  db: Db,
  input: { conversationId: string; role: "user" | "assistant"; content: string; meta?: TutorMessageMeta | null },
): Promise<TutorMessage> {
  const now = new Date().toISOString();
  if (db.mode === "memory") {
    const msg: TutorMessage = {
      id: crypto.randomUUID(),
      conversationId: input.conversationId,
      userId: db.userId,
      role: input.role,
      content: input.content,
      meta: input.meta ?? null,
      createdAt: now,
    };
    db.store.messages.push(msg);
    const conv = db.store.conversations.find((c) => c.id === input.conversationId);
    if (conv) conv.updatedAt = now;
    touchMemory(db);
    return msg;
  }
  const { data, error } = await db.sb
    .from("tutor_messages")
    .insert({
      conversation_id: input.conversationId,
      user_id: db.userId,
      role: input.role,
      content: input.content,
      meta: input.meta ?? null,
    })
    .select("*")
    .single();
  if (error) throw new DbError("tutor.message.insert", error);
  await db.sb.from("tutor_conversations").update({ updated_at: now }).eq("id", input.conversationId);
  return mapMessage(data);
}
