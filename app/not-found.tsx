import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getI18n } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-11 items-center justify-center rounded-xl border border-border bg-surface text-accent shadow-xs">
        <Compass className="size-5" />
      </div>
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-foreground">{t.common.errors.pageNotFound}</h1>
        <p className="max-w-md text-sm text-muted-foreground">{t.common.errors.pageNotFoundDetail}</p>
      </div>
      <Button asChild variant="primary">
        <Link href="/">{t.common.errors.goHome}</Link>
      </Button>
    </div>
  );
}
