import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getProfile } from "@/lib/db/profile";
import { listConversations } from "@/lib/db/tutor";
import { getI18n } from "@/lib/i18n/server";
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
  const db = await getDb();
  const [profile, conversations, sp] = await Promise.all([
    getProfile(db),
    listConversations(db, 30),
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
