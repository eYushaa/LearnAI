import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getLearnerContext } from "@/lib/db/profile";
import { getI18n } from "@/lib/i18n/server";
import { DbErrorView } from "@/components/ui/db-error-view";
import { ProfileForm } from "@/components/settings/profile-form";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.settings.profileTitle };
}

export default async function ProfilePage() {
  let ctx;
  try {
    const db = await getDb();
    ctx = await getLearnerContext(db);
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[profile]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }
  return <ProfileForm initialProfile={ctx.profile} initialPreferences={ctx.preferences} />;
}
