import { getSession } from "@/lib/auth/session";
import { isSupabaseConfigured } from "@/lib/env";
import { env } from "@/lib/env";
import { getI18n } from "@/lib/i18n/server";
import { LandingView } from "@/components/marketing/landing-view";

export default async function HomePage() {
  const [session, { locale, t }] = await Promise.all([getSession(), getI18n()]);

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: t.common.appName,
    description: t.landing.heroSubtitle,
    url: env.siteUrl,
    applicationCategory: "EducationalApplication",
    operatingSystem: "Web",
    inLanguage: locale,
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />
      <LandingView signedIn={Boolean(session)} supabaseConfigured={isSupabaseConfigured()} />
    </>
  );
}
