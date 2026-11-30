import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getProfile } from "@/lib/db/profile";
import { listConversations } from "@/lib/db/tutor";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { TutorWorkspace } from "@/components/tutor/tutor-workspace";
import { TUTOR_MODES, type TutorMode } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.tutor.title };
}

export default async function TutorPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string }>;
}) {
  let db;
  let profile;
  try {
    db = await getDb();
    profile = await getProfile(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[tutor]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  const [conversations, sp] = await Promise.all([
    listConversations(db, 30).catch(() => []),
    searchParams,
  ]);
  const mode = (TUTOR_MODES as readonly string[]).includes(sp.mode ?? "")
    ? (sp.mode as TutorMode)
    : "free";

  return (
    <TutorWorkspace
      initialConversations={conversations}
      initialMode={mode}
      targetLanguage={profile.targetLanguage ?? "en"}
    />
  );
}
