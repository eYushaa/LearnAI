import Link from "next/link";
import { AlertTriangle, Database, RotateCw, ShieldAlert } from "lucide-react";
import type { DbError } from "@/lib/api/http";
import { getI18n } from "@/lib/i18n/server";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

/** Checks whether a Supabase/Postgres error indicates missing schema tables/cache. */
export function isMissingSchemaError(err: DbError): boolean {
  return (
    err.code === "42P01" ||
    err.code === "PGRST205" ||
    /Could not find the table|relation .* does not exist|schema cache/i.test(err.message)
  );
}

/** Checks whether a Supabase/Postgres error indicates missing table-level GRANT privileges. */
export function isPermissionDeniedError(err: DbError): boolean {
  return err.code === "42501" || /permission denied/i.test(err.message);
}

/**
 * Server-rendered diagnostic card shown instead of crashing into the opaque
 * Next.js production Server Component error boundary when Supabase queries fail.
 */
export async function DbErrorView({ error }: { error: DbError }) {
  const { locale } = await getI18n();
  const tr = locale === "tr";
  const missingSchema = isMissingSchemaError(error);
  const permissionDenied = !missingSchema && isPermissionDeniedError(error);

  const title = missingSchema
    ? tr
      ? "Veritabanı tabloları henüz oluşturulmamış"
      : "Database tables are not created yet"
    : permissionDenied
      ? tr
        ? "Veritabanı tablo erişim yetkileri eksik"
        : "Database table permissions are missing"
      : tr
        ? "Veritabanı bağlantısı sırasında hata oluştu"
        : "A database error occurred";

  const description = missingSchema
    ? tr
      ? "Supabase bağlantınız aktif görünüyor, ancak gerekli tablolar veritabanında bulunamadı. Supabase Dashboard → SQL Editor ekranından migration dosyasını çalıştırmanız gerekiyor."
      : "Your Supabase connection is active, but the required database tables could not be found. Run the migration file in Supabase Dashboard → SQL Editor."
    : permissionDenied
      ? tr
        ? "Tablolar mevcut ancak `authenticated` rolünün `public` şeması ve tablolar üzerinde GRANT yetkisi eksik. Supabase Dashboard → SQL Editor üzerinden yetki migration dosyasını çalıştırın."
        : "The tables exist, but the `authenticated` role is missing GRANT privileges on the `public` schema and tables. Run the grants migration file in Supabase Dashboard → SQL Editor."
      : tr
        ? "Verileriniz yüklenirken beklenmeyen bir veritabanı hatası oluştu. Lütfen sayfayı yenileyin veya tekrar giriş yapın."
        : "An unexpected database error occurred while loading your data. Please reload the page or sign in again.";

  const migrationFile = missingSchema
    ? "supabase/migrations/20261130000000_init.sql"
    : "supabase/migrations/20261130000001_grants.sql";

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-10">
      <Card className="w-full max-w-xl border-danger/30">
        <CardHeader className="space-y-3">
          <div className="flex size-12 items-center justify-center rounded-2xl border-2 border-danger/30 bg-danger-soft text-danger">
            {missingSchema ? (
              <Database className="size-6" />
            ) : permissionDenied ? (
              <ShieldAlert className="size-6" />
            ) : (
              <AlertTriangle className="size-6" />
            )}
          </div>
          <CardTitle className="text-xl">{title}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>

          {(missingSchema || permissionDenied) && (
            <div className="rounded-xl border border-border bg-surface-muted/70 p-3.5 text-xs leading-relaxed text-foreground">
              <p className="font-bold">{tr ? "Kurulum Adımı:" : "Setup Step:"}</p>
              <p className="mt-1 text-muted-foreground">
                {tr
                  ? "Supabase Dashboard → SQL Editor → New query bölümüne "
                  : "Open Supabase Dashboard → SQL Editor → New query and execute "}
                <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-[11px] text-foreground">
                  {migrationFile}
                </code>
                {tr ? " içeriğini yapıştırıp Run butonuna basın." : "."}
              </p>
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface-muted/50 px-3.5 py-2.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
              {tr ? "Hata Detayı" : "Error Details"}
            </p>
            <code className="mt-1 block break-all font-mono text-xs text-foreground">{error.message}</code>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button asChild variant="accent">
              <a href="">
                <RotateCw /> {tr ? "Tekrar dene" : "Retry"}
              </a>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/login">{tr ? "Giriş sayfasına dön" : "Back to login"}</Link>
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
