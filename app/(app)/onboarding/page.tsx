import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthError, getDb } from "@/lib/auth/session";
import { DbError } from "@/lib/api/http";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath } from "@/lib/db/curriculum";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/states";
import { DbErrorView } from "@/components/ui/db-error-view";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.onboarding.title };
}

export default async function OnboardingPage() {
  const { t } = await getI18n();
  let ctx;
  let activePath = null;
  try {
    const db = await getDb();
    ctx = await getLearnerContext(db);
    activePath = await getActivePath(db).catch((err) => {
      console.error("[onboarding:activePath]", err instanceof Error ? err.message : err);
      return null;
    });
  } catch (err) {
    if (err instanceof AuthError) redirect("/login");
    if (err instanceof DbError) {
      console.error("[onboarding]", err.message);
      return <DbErrorView error={err} />;
    }
    throw err;
  }

  return (
    <div>
      <PageHeader title={t.onboarding.title} description={t.onboarding.subtitle} />
      <OnboardingWizard
        initialProfile={ctx.profile}
        initialPreferences={ctx.preferences}
        hasActivePath={Boolean(activePath)}
      />
    </div>
  );
}
