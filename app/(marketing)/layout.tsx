import { getSession } from "@/lib/auth/session";
import { MarketingHeader } from "@/components/layout/marketing-header";
import { MarketingFooter } from "@/components/layout/marketing-footer";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <MarketingHeader signedIn={Boolean(session)} />
      <main className="flex-1">{children}</main>
      <MarketingFooter />
    </div>
  );
}
