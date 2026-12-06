import { NextResponse } from "next/server";
import { z } from "zod";
import { ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { DEMO_PROFILE_COOKIE, DEMO_PROGRESS_COOKIE, demoCookieOptions } from "@/lib/auth/demo-token";
import { serializeDemoProfileCookie } from "@/lib/demo/cookie-state";
import { getLearnerContext, updateProfile } from "@/lib/db/profile";
import { archivePath, createPathWithNodes, getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { logActivity } from "@/lib/db/activity";
import { computeNodeStates, normalizeCurriculumNodes } from "@/lib/services/progression";
import { CurriculumNodeSchema, CurriculumOutlineSchema } from "@/lib/ai/schemas";

export const maxDuration = 30;

const FinalizeSchema = z.object({
  reset: z.boolean().optional(),
  outline: CurriculumOutlineSchema,
  nodes: z.array(CurriculumNodeSchema).min(2).max(40),
  source: z.enum(["ai", "demo"]).default("ai"),
});

export const POST = route("curriculum.generate.finalize", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, FinalizeSchema);
  const ctx = await getLearnerContext(db);

  const existing = await getActivePath(db);
  if (existing) {
    if (!body.reset) {
      const savedNodes = await getNodes(db, existing.id);
      const progress = await getProgress(
        db,
        savedNodes.map((n) => n.id),
      );
      return ok({ path: existing, ...computeNodeStates(savedNodes, progress, existing.startingLevel) });
    }
    await archivePath(db, existing.id);
  }

  const normalized = normalizeCurriculumNodes(body.nodes, 1);
  const path = await createPathWithNodes(db, {
    path: {
      title: body.outline.title,
      description: body.outline.description,
      nativeLanguage: ctx.profile.nativeLanguage ?? "tr",
      targetLanguage: ctx.profile.targetLanguage ?? "en",
      startingLevel: body.outline.startingLevel,
      targetLevel: body.outline.targetLevel,
      estimatedDays: body.outline.estimatedDays,
      source: body.source,
    },
    nodes: normalized,
    snapshot: { title: body.outline.title, description: body.outline.description, nodes: normalized },
    reason: "Initial personalized curriculum (staged)",
  });

  await updateProfile(db, { onboardingCompleted: true });
  await logActivity(db, { kind: "curriculum", minutes: 2, refId: path.id, label: path.title });

  const savedNodes = await getNodes(db, path.id);
  const progress = await getProgress(
    db,
    savedNodes.map((n) => n.id),
  );
  const payload = { path, ...computeNodeStates(savedNodes, progress, path.startingLevel) };

  if (db.mode === "memory") {
    const updatedCtx = await getLearnerContext(db);
    const res = NextResponse.json({ data: payload });
    if (updatedCtx.preferences) {
      res.cookies.set(
        DEMO_PROFILE_COOKIE,
        serializeDemoProfileCookie(db.userId, updatedCtx.profile, updatedCtx.preferences),
        demoCookieOptions(req),
      );
    }
    if (body.reset) {
      res.cookies.delete(DEMO_PROGRESS_COOKIE);
    }
    return res;
  }

  return ok(payload);
});
