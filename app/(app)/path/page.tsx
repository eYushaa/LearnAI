import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath, getNodes, getProgress, listVersions } from "@/lib/db/curriculum";
import { computeNodeStates } from "@/lib/services/progression";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { PathView } from "@/components/learning-map/path-view";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.path.title };
}

export default async function LearningPathPage() {
  let db;
  let ctx;
  try {
    db = await getDb();
    ctx = await getLearnerContext(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[path]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const path = await getActivePath(db).catch((err) => {
    console.error("[path:activePath]", err instanceof Error ? err.message : err);
    return null;
  });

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

  try {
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
  } catch (err) {
    if (err instanceof DbError) {
      console.error("[path:nodes]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }
}
