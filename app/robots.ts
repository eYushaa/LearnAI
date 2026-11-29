import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/explore", "/login", "/register", "/privacy", "/terms"],
        disallow: ["/api/", "/dashboard", "/path", "/lessons/", "/translator", "/tutor", "/vocabulary", "/progress", "/profile", "/settings", "/onboarding"],
      },
    ],
    sitemap: `${env.siteUrl}/sitemap.xml`,
  };
}
