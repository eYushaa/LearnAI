import type { Metadata } from "next";
import { getI18n } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return { title: t.legal.termsTitle };
}

export default async function TermsPage() {
  const { t } = await getI18n();
  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6 sm:py-16">
      <h1 className="text-3xl font-semibold tracking-tight text-foreground">{t.legal.termsTitle}</h1>
      <p className="mt-2 text-xs text-muted-foreground">{t.legal.termsUpdated}</p>
      <div className="mt-8 space-y-6">
        {t.legal.termsSections.map((sec) => (
          <section key={sec.heading} className="space-y-2 rounded-xl border border-border bg-surface p-5">
            <h2 className="text-base font-semibold text-foreground">{sec.heading}</h2>
            <p className="text-sm leading-relaxed text-muted-foreground">{sec.body}</p>
          </section>
        ))}
      </div>
    </article>
  );
}
