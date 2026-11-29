import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress, listVersions } from "@/lib/db/curriculum";
import { computeNodeStates } from "@/lib/services/progression";
import { getI18n } from "@/lib/i18n/server";
import { PathView } from "@/components/learning-map/path-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.path.title };
}

export default async function LearningPathPage() {
  const db = await getDb();
  const [ctx, path] = await Promise.all([getLearnerContext(db), getActivePath(db)]);

  if (!path) {
    return (
      <PathView
        initialPath={null}
        initialNodes={[]}
        initialSummary={null}
        initialVersions={[]}
        preferences={ctx.preferences}
      />
    );
  }

  const [nodes, versions] = await Promise.all([getNodes(db, path.id), listVersions(db, path.id)]);
  const progress = await getProgress(
    db,
    nodes.map((n) => n.id),
  );
  const { nodes: withState, summary } = computeNodeStates(nodes, progress, path.startingLevel);

  return (
    <PathView
      initialPath={path}
      initialNodes={withState}
      initialSummary={summary}
      initialVersions={versions}
      preferences={ctx.preferences}
    />
  );
}
