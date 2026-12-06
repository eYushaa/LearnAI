import { z } from "zod";
import { ApiError, ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { generateCurriculumStage } from "@/lib/ai/curriculum-generator";
import { CurriculumOutlineSchema } from "@/lib/ai/schemas";

export const maxDuration = 60;

const StageSchema = z.object({
  outline: CurriculumOutlineSchema,
  stageIndex: z.number().int().min(0).max(5),
  previousNodes: z
    .array(
      z.object({
        key: z.string().min(1).max(80),
        title: z.string().min(1).max(140),
        stageKey: z.string().min(1).max(60),
        branchKey: z.string().min(1).max(60),
      }),
    )
    .max(40)
    .default([]),
});

export const POST = route("curriculum.generate.stage", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, StageSchema);
  const stage = body.outline.stages[body.stageIndex];
  if (!stage) {
    throw new ApiError("VALIDATION_ERROR", "Stage index is out of range.");
  }

  const ctx = await getLearnerContext(db);
  const res = await generateCurriculumStage(ctx, body.outline, body.stageIndex, body.previousNodes);
  return ok({
    stageIndex: body.stageIndex,
    stageTitle: stage.stageTitle,
    nodes: res.nodes,
    source: res.source,
    model: res.model,
  });
});
