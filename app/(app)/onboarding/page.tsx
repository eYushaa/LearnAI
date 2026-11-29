import type { Metadata } from "next";
import { getDb } from "@/lib/auth/session";
import { getLearnerContext } from "@/lib/db/profile";
import { getActivePath } from "@/lib/db/curriculum";
import { getI18n } from "@/lib/i18n/server";
import { PageHeader } from "@/components/ui/states";
import { OnboardingWizard } from "@/components/onboarding/onboarding-wizard";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.onboarding.title };
}

export default async function OnboardingPage() {
  const [{ t }, db] = await Promise.all([getI18n(), getDb()]);
  const [{ profile, preferences }, activePath] = await Promise.all([getLearnerContext(db), getActivePath(db)]);

  return (
    <div>
      <PageHeader title={t.onboarding.title} description={t.onboarding.subtitle} />
      <OnboardingWizard
        initialProfile={profile}
        initialPreferences={preferences}
        hasActivePath={Boolean(activePath)}
      />
    </div>
  );
}
