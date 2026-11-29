import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return ["", "/explore", "/login", "/register", "/privacy", "/terms"].map((path) => ({
    url: `${env.siteUrl}${path}`,
    lastModified: now,
    changeFrequency: path === "" || path === "/explore" ? "weekly" : "monthly",
    priority: path === "" ? 1 : path === "/explore" ? 0.85 : 0.6,
  }));
}
