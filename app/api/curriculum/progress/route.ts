import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getActivePath, getNodes, getProgress } from "@/lib/db/curriculum";
import { computeNodeStates } from "@/lib/services/progression";

export const GET = route("curriculum.progress", async () => {
  const db = await getDb();
  const path = await getActivePath(db);
  if (!path) return ok({ summary: null });
  const nodes = await getNodes(db, path.id);
  const progress = await getProgress(
    db,
    nodes.map((n) => n.id),
  );
  const { summary } = computeNodeStates(nodes, progress, path.startingLevel);
  return ok({ summary });
});
