"use client";

import * as React from "react";
import { AlertCircle, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/lib/i18n/client";

export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  const { t } = useI18n();
  React.useEffect(() => {
    console.error("[ui:error]", error.message);
  }, [error]);

  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 px-4 text-center">
      <div className="flex size-11 items-center justify-center rounded-xl border border-danger/25 bg-danger-soft text-danger">
        <AlertCircle className="size-5" />
      </div>
      <div className="space-y-1">
        <h2 className="text-lg font-semibold text-foreground">{t.common.errors.somethingWrong}</h2>
        <p className="max-w-md text-sm text-muted-foreground">{t.common.errors.generic}</p>
      </div>
      <Button type="button" variant="secondary" onClick={reset}>
        <RotateCw /> {t.common.actions.retry}
      </Button>
    </div>
  );
}
