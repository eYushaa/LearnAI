import { ok, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { getActivePath, getNodes, getProgress, listVersions } from "@/lib/db/curriculum";
import { computeNodeStates } from "@/lib/services/progression";

export const GET = route("curriculum.get", async () => {
  const db = await getDb();
  const path = await getActivePath(db);
  if (!path) {
    return ok({ path: null, nodes: [], summary: null, versions: [] });
  }
  const [nodes, versions] = await Promise.all([getNodes(db, path.id), listVersions(db, path.id)]);
  const progress = await getProgress(
    db,
    nodes.map((n) => n.id),
  );
  const computed = computeNodeStates(nodes, progress, path.startingLevel);
  return ok({ path, ...computed, versions });
});
