import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { getI18n } from "@/lib/i18n/server";
import { ProfileForm } from "@/components/settings/profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.profileTitle };
}

export default async function ProfilePage() {
  const db = await getDb();
  const { profile, preferences } = await getLearnerContext(db);
  return <ProfileForm initialProfile={profile} initialPreferences={preferences} />;
}
