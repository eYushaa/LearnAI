import { z } from "zod";
import { ok, parseBody, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { cleanLine } from "@/lib/security/sanitize";
import { createCollection } from "@/lib/db/vocabulary";

const CreateCollectionSchema = z.object({
  name: z.string().min(1).max(60),
});

export const POST = route("vocabulary.collections.create", async (req) => {
  const db = await getDb();
  const body = await parseBody(req, CreateCollectionSchema);
  const collection = await createCollection(db, cleanLine(body.name, 60));
  return ok({ collection }, { status: 201 });
});
