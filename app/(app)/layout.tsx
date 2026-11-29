import { redirect } from "next/navigation";
import { getDb, getSession } from "@/lib/auth/session";
import { getProfile } from "@/lib/db/profile";
import { isAIConfigured } from "@/lib/ai/config";
import { isSupabaseConfigured } from "@/lib/env";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const db = await getDb();
  const profile = await getProfile(db);

  return (
    <AppShell
      profile={profile}
      aiConfigured={isAIConfigured()}
      supabaseConfigured={isSupabaseConfigured()}
    >
      {children}
    </AppShell>
  );
}
