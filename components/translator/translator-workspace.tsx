"use client";

import * as React from "react";
import { ArrowLeftRight, BookPlus, Check, Copy, Eraser, Languages, Star } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { EmptyState, ErrorState, PageHeader } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { LANGUAGES, languageName } from "@/lib/languages";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { TRANSLATION_STYLES, type TranslationRecord, type TranslationStyle } from "@/lib/types";

export function TranslatorWorkspace({
  defaultSource,
  defaultTarget,
  initialHistory,
}: {
  defaultSource: string;
  defaultTarget: string;
  initialHistory: TranslationRecord[];
}) {
  const { t, locale } = useI18n();
  const [sourceLang, setSourceLang] = React.useState(defaultSource || "auto");
  const [targetLang, setTargetLang] = React.useState(defaultTarget || "en");
  const [style, setStyle] = React.useState<TranslationStyle>("natural");
  const [includeLiteral, setIncludeLiteral] = React.useState(true);
  const [enrich, setEnrich] = React.useState(true);
  const [text, setText] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [active, setActive] = React.useState<TranslationRecord | null>(initialHistory[0] ?? null);
  const [history, setHistory] = React.useState<TranslationRecord[]>(initialHistory);
  const [historyTab, setHistoryTab] = React.useState<"all" | "favorites">("all");
  const [copied, setCopied] = React.useState(false);
  const [savedTerms, setSavedTerms] = React.useState<Set<string>>(() => new Set());

  function swap() {
    if (sourceLang === "auto") {
      const detected = active?.detectedLang || (targetLang === "tr" ? "en" : "tr");
      setSourceLang(targetLang);
      setTargetLang(detected);
    } else {
      setSourceLang(targetLang);
      setTargetLang(sourceLang);
    }
    if (active?.translatedText) {
      setText(active.translatedText);
    }
  }

  async function translate(e?: React.FormEvent) {
    e?.preventDefault();
    if (!text.trim()) return;
    setError(null);
    setLoading(true);
    try {
      const res = await apiFetch<{ translation: TranslationRecord }>("/api/translate", {
        method: "POST",
        json: { text, sourceLang, targetLang, style, includeLiteral, enrich },
      });
      setActive(res.translation);
      setHistory((prev) => [res.translation, ...prev.filter((x) => x.id !== res.translation.id)].slice(0, 40));
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }

  async function toggleFavorite(item: TranslationRecord) {
    try {
      const res = await apiFetch<{ item: TranslationRecord }>("/api/translations/favorite", {
        method: "POST",
        json: { id: item.id, favorite: !item.isFavorite },
      });
      setHistory((prev) => prev.map((x) => (x.id === res.item.id ? res.item : x)));
      if (active?.id === res.item.id) setActive(res.item);
    } catch (err) {
      toast.error(errorMessage(err, t));
    }
  }

  async function saveWord(term: string, translation: string, example?: string) {
    try {
      await apiFetch("/api/vocabulary", {
        method: "POST",
        json: {
          term,
          translation,
          examples: example ? [example] : [],
          language: active?.targetLang ?? targetLang,
          source: "translation",
          sourceRef: active?.id ?? null,
        },
      });
      setSavedTerms((prev) => new Set(prev).add(term));
      toast.success(t.common.actions.savedToNotebook);
    } catch (err) {
      toast.error(errorMessage(err, t));
    }
  }

  function copyOutput() {
    if (!active?.translatedText) return;
    navigator.clipboard.writeText(active.translatedText).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  const visibleHistory = historyTab === "favorites" ? history.filter((h) => h.isFavorite) : history;

  return (
    <div className="space-y-6">
      <PageHeader title={t.translator.title} description={t.translator.subtitle} />

      <form onSubmit={translate} className="space-y-4">
        {/* Controls bar */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-border bg-surface p-3 shadow-xs">
          <NativeSelect
            aria-label={t.translator.sourceLabel}
            value={sourceLang}
            onChange={(e) => setSourceLang(e.target.value)}
            className="w-full sm:w-44"
          >
            <option value="auto">{t.translator.autoDetect}</option>
            {LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageName(code, locale)}
              </option>
            ))}
          </NativeSelect>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={swap}
            aria-label={t.translator.swapLanguages}
            title={t.translator.swapLanguages}
          >
            <ArrowLeftRight className="size-4" />
          </Button>

          <NativeSelect
            aria-label={t.translator.targetLabel}
            value={targetLang}
            onChange={(e) => setTargetLang(e.target.value)}
            className="w-full sm:w-44"
          >
            {LANGUAGES.map((code) => (
              <option key={code} value={code}>
                {languageName(code, locale)}
              </option>
            ))}
          </NativeSelect>

          <div className="flex flex-wrap items-center gap-1.5 sm:ml-auto">
            <span className="mr-1 text-xs text-muted-foreground">{t.translator.styleLabel}:</span>
            {TRANSLATION_STYLES.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStyle(st)}
                className={cn(
                  "cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors",
                  style === st
                    ? "border-accent bg-accent-soft text-accent-soft-foreground"
                    : "border-border bg-surface text-muted-foreground hover:text-foreground",
                )}
              >
                {t.translator.styles[st]}
              </button>
            ))}
          </div>
        </div>

        {/* Two-column workspace */}
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardContent className="flex h-full flex-col justify-between gap-3 pt-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-muted-foreground">
                  <Label htmlFor="srcText">{t.translator.sourceLabel}</Label>
                  {active?.detectedLang && sourceLang === "auto" && (
                    <span>{fmt(t.translator.detectedAs, { lang: languageName(active.detectedLang, locale) })}</span>
                  )}
                </div>
                <Textarea
                  id="srcText"
                  value={text}
                  maxLength={4000}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={t.translator.placeholder}
                  className="min-h-[168px] border-0 px-0 shadow-none focus-visible:ring-0"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <span className="text-[11px] text-muted-foreground">
                  {fmt(t.translator.charLimit, { count: text.length })}
                </span>
                <div className="flex items-center gap-2">
                  {text && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setText("");
                      }}
                    >
                      <Eraser /> {t.common.actions.clear}
                    </Button>
                  )}
                  <Button type="submit" size="sm" variant="accent" loading={loading} disabled={!text.trim()}>
                    <Languages /> {loading ? t.translator.translating : t.translator.translateButton}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="flex h-full flex-col justify-between gap-3 pt-4">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[13px] font-medium text-foreground">{t.translator.targetLabel}</span>
                  {active && (
                    <div className="flex items-center gap-1.5">
                      <Badge variant={active.provider === "libretranslate" ? "success" : active.provider === "ai" ? "accent" : "neutral"}>
                        {t.translator.providers[active.provider]}
                      </Badge>
                      {active.enriched && active.provider === "libretranslate" && (
                        <Badge variant="accent">{t.translator.providers.aiEnriched}</Badge>
                      )}
                    </div>
                  )}
                </div>

                <div className="min-h-[168px] whitespace-pre-wrap text-sm leading-relaxed text-foreground">
                  {active ? (
                    active.translatedText
                  ) : (
                    <span className="text-subtle-foreground">{t.translator.outputPlaceholder}</span>
                  )}
                </div>
              </div>

              {active && (
                <div className="flex flex-wrap items-center justify-end gap-1.5 border-t border-border pt-3">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => saveWord(active.translatedText.slice(0, 120), active.sourceText.slice(0, 180))}
                  >
                    <BookPlus /> {t.common.actions.saveToNotebook}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => toggleFavorite(active)}
                    aria-label={active.isFavorite ? t.translator.favoriteRemove : t.translator.favoriteAdd}
                  >
                    <Star className={cn("size-4", active.isFavorite && "fill-warning text-warning")} />
                  </Button>
                  <Button type="button" size="sm" variant="secondary" onClick={copyOutput}>
                    {copied ? <Check className="text-success" /> : <Copy />}
                    {copied ? t.common.actions.copied : t.common.actions.copy}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Toggles */}
        <div className="flex flex-wrap gap-5 text-xs text-muted-foreground">
          <label className="flex cursor-pointer items-center gap-2">
            <Switch checked={includeLiteral} onCheckedChange={setIncludeLiteral} />
            <span>{t.translator.literalToggle}</span>
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <Switch checked={enrich} onCheckedChange={setEnrich} />
            <span>{t.translator.enrichToggle}</span>
          </label>
        </div>
      </form>

      {error && <ErrorState title={error} onRetry={() => translate()} retryLabel={t.common.actions.retry} />}

      {/* Enrichment Breakdown */}
      {active?.enrichment && (
        <Card>
          <CardContent className="pt-5">
            <Tabs defaultValue="overview">
              <TabsList className="flex-wrap h-auto">
                <TabsTrigger value="overview">{t.translator.tabs.overview}</TabsTrigger>
                <TabsTrigger value="grammar">{t.translator.tabs.grammar}</TabsTrigger>
                <TabsTrigger value="vocabulary">{t.translator.tabs.vocabulary}</TabsTrigger>
                <TabsTrigger value="examples">{t.translator.tabs.examples}</TabsTrigger>
              </TabsList>

              <TabsContent value="overview" className="space-y-4">
                {active.enrichment.literal && (
                  <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">{t.translator.literalLabel}</p>
                    <p className="mt-1 text-foreground">{active.enrichment.literal}</p>
                  </div>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {active.enrichment.formal && (
                    <div className="rounded-lg border border-border p-3 text-sm">
                      <p className="text-xs font-medium text-muted-foreground">{t.translator.formalLabel}</p>
                      <p className="mt-1 text-foreground">{active.enrichment.formal}</p>
                    </div>
                  )}
                  {active.enrichment.informal && (
                    <div className="rounded-lg border border-border p-3 text-sm">
                      <p className="text-xs font-medium text-muted-foreground">{t.translator.informalLabel}</p>
                      <p className="mt-1 text-foreground">{active.enrichment.informal}</p>
                    </div>
                  )}
                </div>
                {active.enrichment.alternatives.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-medium text-muted-foreground">{t.translator.alternativesLabel}</p>
                    <div className="space-y-2">
                      {active.enrichment.alternatives.map((alt, i) => (
                        <div key={i} className="rounded-lg border border-border px-3.5 py-2.5 text-sm">
                          <p className="font-medium text-foreground">{alt.text}</p>
                          <p className="text-xs text-muted-foreground">{alt.note}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </TabsContent>

              <TabsContent value="grammar" className="space-y-2.5">
                {active.enrichment.grammar.map((g, i) => (
                  <div key={i} className="rounded-lg border border-border p-3.5 text-sm">
                    <p className="font-medium text-foreground">{g.point}</p>
                    <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{g.explanation}</p>
                  </div>
                ))}
              </TabsContent>

              <TabsContent value="vocabulary" className="grid gap-2.5 sm:grid-cols-2">
                {active.enrichment.vocabulary.map((v, i) => {
                  const saved = savedTerms.has(v.term);
                  return (
                    <div key={`${v.term}-${i}`} className="flex items-center justify-between gap-2 rounded-lg border border-border p-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{v.term}</p>
                        <p className="truncate text-xs text-muted-foreground">{v.translation}</p>
                        {v.note && <p className="text-[11px] text-subtle-foreground">{v.note}</p>}
                      </div>
                      <Button
                        type="button"
                        size="icon-sm"
                        variant={saved ? "secondary" : "ghost"}
                        disabled={saved}
                        onClick={() => saveWord(v.term, v.translation)}
                        aria-label={t.common.actions.saveToNotebook}
                      >
                        {saved ? <Check className="text-success" /> : <BookPlus />}
                      </Button>
                    </div>
                  );
                })}
              </TabsContent>

              <TabsContent value="examples" className="space-y-3">
                {active.enrichment.context && (
                  <div className="rounded-lg border border-border bg-surface-muted/40 p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">{t.translator.contextLabel}</p>
                    <p className="mt-1">{active.enrichment.context}</p>
                  </div>
                )}
                {active.enrichment.usage && (
                  <div className="rounded-lg border border-border p-3 text-sm">
                    <p className="text-xs font-medium text-muted-foreground">{t.translator.usageLabel}</p>
                    <p className="mt-1">{active.enrichment.usage}</p>
                  </div>
                )}
                {active.enrichment.examples.map((ex, i) => (
                  <div key={i} className="rounded-lg border border-border p-3 text-sm">
                    <p className="font-medium text-foreground">{ex.source}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{ex.translation}</p>
                  </div>
                ))}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      )}

      {/* History & Favorites */}
      <Card>
        <CardHeader className="flex-row items-center justify-between space-y-0">
          <CardTitle>{t.translator.historyTitle}</CardTitle>
          <div className="inline-flex rounded-lg border border-border bg-surface-muted p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setHistoryTab("all")}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 font-medium",
                historyTab === "all" ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground",
              )}
            >
              {t.translator.historyTabAll}
            </button>
            <button
              type="button"
              onClick={() => setHistoryTab("favorites")}
              className={cn(
                "cursor-pointer rounded-md px-2.5 py-1 font-medium",
                historyTab === "favorites" ? "bg-surface text-foreground shadow-xs" : "text-muted-foreground",
              )}
            >
              {t.translator.historyTabFavorites}
            </button>
          </div>
        </CardHeader>
        <CardContent>
          {visibleHistory.length === 0 ? (
            <EmptyState
              title={historyTab === "favorites" ? t.translator.emptyFavorites : t.translator.emptyHistory}
              className="py-6"
            />
          ) : (
            <ul className="divide-y divide-border">
              {visibleHistory.slice(0, 15).map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      setActive(item);
                      setText(item.sourceText);
                      setSourceLang(item.sourceLang);
                      setTargetLang(item.targetLang);
                      setStyle(item.style);
                    }}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <p className="truncate text-sm font-medium text-foreground">{item.sourceText}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {item.translatedText} · {t.translator.providers[item.provider]}
                    </p>
                  </button>
                  <Button
                    type="button"
                    size="icon-sm"
                    variant="ghost"
                    onClick={() => toggleFavorite(item)}
                    aria-label={item.isFavorite ? t.translator.favoriteRemove : t.translator.favoriteAdd}
                  >
                    <Star className={cn("size-4", item.isFavorite && "fill-warning text-warning")} />
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
