import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import { GeistMono } from "geist/font/mono";
import "./globals.css";
import { Providers } from "@/components/layout/providers";
import { getI18n } from "@/lib/i18n/server";
import { env } from "@/lib/env";

const nunito = Nunito({
  subsets: ["latin", "latin-ext"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-nunito",
  display: "swap",
});

export async function generateMetadata(): Promise<Metadata> {
  const { locale, t } = await getI18n();
  return {
    metadataBase: new URL(env.siteUrl),
    title: {
      default: `${t.common.appName} — ${t.common.tagline}`,
      template: `%s · ${t.common.appName}`,
    },
    description: t.landing.heroSubtitle,
    keywords: [
      "LinguaPath",
      "language learning",
      "AI tutor",
      "personalized curriculum",
      "dil öğrenme",
      "yapay zeka",
      "spaced repetition",
    ],
    authors: [{ name: "LinguaPath" }],
    alternates: { canonical: "/" },
    robots: { index: true, follow: true },
    openGraph: {
      title: `${t.common.appName} — ${t.common.tagline}`,
      description: t.landing.heroSubtitle,
      type: "website",
      locale: locale === "tr" ? "tr_TR" : "en_US",
      siteName: t.common.appName,
    },
    twitter: {
      card: "summary_large_image",
      title: `${t.common.appName} — ${t.common.tagline}`,
      description: t.landing.heroSubtitle,
    },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f9fb" },
    { media: "(prefers-color-scheme: dark)", color: "#131f24" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { locale, t } = await getI18n();

  return (
    <html lang={locale} suppressHydrationWarning className={`${nunito.variable} ${GeistMono.variable}`}>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased">
        <Providers locale={locale} dictionary={t}>
          {children}
        </Providers>
      </body>
    </html>
  );
}
