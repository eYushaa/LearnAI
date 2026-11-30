"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { BookOpen, BookPlus, Check, ExternalLink, Search, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { EmptyState, ErrorState } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { apiFetch, errorMessage } from "@/lib/api/client";
import type { DictionaryEntry, OpenBookItem } from "@/lib/external/open-apis-pure";

export function ExploreWorkspace({
  initialWord,
  initialEntry,
  initialProvider = null,
  initialSourceUrl = null,
  initialTopic,
  initialBooks,
  signedIn,
}: {
  initialWord: string;
  initialEntry: DictionaryEntry | null;
  initialProvider?: string | null;
  initialSourceUrl?: string | null;
  initialTopic: string;
  initialBooks: OpenBookItem[];
  signedIn: boolean;
}) {
  const { t } = useI18n();

  const [wordQuery, setWordQuery] = React.useState(initialWord);
  const [searchedWord, setSearchedWord] = React.useState(initialWord);
  const [entry, setEntry] = React.useState<DictionaryEntry | null>(initialEntry);
  const [dictProvider, setDictProvider] = React.useState<string | null>(initialProvider);
  const [dictSourceUrl, setDictSourceUrl] = React.useState<string | null>(initialSourceUrl);
  const [dictLoading, setDictLoading] = React.useState(false);
  const [dictError, setDictError] = React.useState<string | null>(null);
  const [savedWords, setSavedWords] = React.useState<Set<string>>(() => new Set());
  const [savingWord, setSavingWord] = React.useState(false);

  const [bookQuery, setBookQuery] = React.useState(initialTopic);
  const [books, setBooks] = React.useState<OpenBookItem[]>(initialBooks);
  const [booksLoading, setBooksLoading] = React.useState(false);
  const [booksError, setBooksError] = React.useState<string | null>(null);

  const audioRef = React.useRef<HTMLAudioElement | null>(null);

  async function lookupWord(target: string) {
    const clean = target.trim();
    if (!clean) return;
    setWordQuery(clean);
    setSearchedWord(clean);
    setDictError(null);
    setDictLoading(true);
    try {
      const res = await apiFetch<{
        found: boolean;
        entry: DictionaryEntry | null;
        provider?: string;
        sourceUrl?: string;
      }>(`/api/open/dictionary?word=${encodeURIComponent(clean)}`);
      setEntry(res.entry);
      setDictProvider(res.provider ?? null);
      setDictSourceUrl(res.sourceUrl ?? null);
    } catch (err) {
      setDictError(errorMessage(err, t));
    } finally {
      setDictLoading(false);
    }
  }

  async function searchBooks(topic: string) {
    const clean = topic.trim();
    if (!clean) return;
    setBookQuery(clean);
    setBooksError(null);
    setBooksLoading(true);
    try {
      const res = await apiFetch<{ items: OpenBookItem[] }>(
        `/api/open/books?q=${encodeURIComponent(clean)}&limit=8`,
      );
      setBooks(res.items);
    } catch (err) {
      setBooksError(errorMessage(err, t));
    } finally {
      setBooksLoading(false);
    }
  }

  async function saveCurrentWord() {
    if (!entry || savingWord) return;
    const firstMeaning = entry.meanings[0];
    const firstDef = firstMeaning?.definitions[0];
    setSavingWord(true);
    try {
      await apiFetch("/api/vocabulary", {
        method: "POST",
        json: {
          term: entry.word,
          translation: "",
          definition: firstDef?.definition ?? "",
          partOfSpeech: firstMeaning?.partOfSpeech ?? null,
          pronunciation: entry.phonetic,
          examples: firstDef?.example ? [firstDef.example] : [],
          language: "en",
          source: "custom",
        },
      });
      setSavedWords((prev) => new Set(prev).add(entry.word.toLowerCase()));
      toast.success(t.common.actions.savedToNotebook);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSavingWord(false);
    }
  }

  function playAudio(url: string) {
    if (!audioRef.current) {
      audioRef.current = new Audio(url);
    } else {
      audioRef.current.src = url;
    }
    audioRef.current.play().catch(() => undefined);
  }

  const isSaved = entry ? savedWords.has(entry.word.toLowerCase()) : false;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 space-y-8">
      <header className="max-w-3xl space-y-3">
        <Badge variant="accent">{t.explore.badge}</Badge>
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">{t.explore.title}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground sm:text-base">{t.explore.subtitle}</p>
      </header>

      <Tabs defaultValue="dictionary" className="space-y-6">
        <TabsList className="h-auto flex-wrap">
          <TabsTrigger value="dictionary">{t.explore.tabs.dictionary}</TabsTrigger>
          <TabsTrigger value="books">{t.explore.tabs.books}</TabsTrigger>
        </TabsList>

        {/* Tab 1: Free Dictionary API */}
        <TabsContent value="dictionary">
          <section aria-labelledby="dict-heading" className="space-y-5">
            <h2 id="dict-heading" className="sr-only">
              {t.explore.tabs.dictionary}
            </h2>

            <Card>
              <CardContent className="space-y-3 pt-5">
                <form
                  role="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    lookupWord(wordQuery);
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                    <Input
                      aria-label={t.explore.dictionary.searchLabel}
                      value={wordQuery}
                      onChange={(e) => setWordQuery(e.target.value)}
                      placeholder={t.explore.dictionary.placeholder}
                      className="pl-9"
                    />
                  </div>
                  <Button type="submit" variant="accent" loading={dictLoading}>
                    {t.explore.dictionary.searchButton}
                  </Button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {t.explore.dictionary.quickWords.map((w) => (
                    <button
                      key={w}
                      type="button"
                      onClick={() => lookupWord(w)}
                      className="cursor-pointer rounded-md border border-border bg-surface-muted/60 px-2.5 py-1 text-xs text-foreground transition-colors hover:border-accent"
                    >
                      {w}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {dictError && (
              <ErrorState
                title={dictError}
                onRetry={() => lookupWord(searchedWord)}
                retryLabel={t.common.actions.retry}
              />
            )}

            {!dictError && !entry && !dictLoading && (
              <Card>
                <EmptyState
                  icon={BookOpen}
                  title={fmt(t.explore.dictionary.notFound, { word: searchedWord })}
                />
              </Card>
            )}

            {entry && (
              <article className="rounded-xl border border-border bg-surface p-5 shadow-xs sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h3 className="text-2xl font-semibold tracking-tight text-foreground">{entry.word}</h3>
                    {entry.phonetic && (
                      <span className="font-mono text-sm text-muted-foreground">{entry.phonetic}</span>
                    )}
                    {entry.audioUrl && (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={() => playAudio(entry.audioUrl!)}
                      >
                        <Volume2 /> {t.explore.dictionary.playAudio}
                      </Button>
                    )}
                  </div>

                  {signedIn ? (
                    <Button
                      type="button"
                      size="sm"
                      variant={isSaved ? "secondary" : "accent"}
                      disabled={isSaved}
                      loading={savingWord}
                      onClick={saveCurrentWord}
                    >
                      {isSaved ? <Check className="text-success" /> : <BookPlus />}
                      {isSaved ? t.common.actions.savedToNotebook : t.common.actions.saveToNotebook}
                    </Button>
                  ) : (
                    <Button asChild size="sm" variant="secondary">
                      <Link href="/login">{t.explore.dictionary.savePrompt}</Link>
                    </Button>
                  )}
                </div>

                <div className="grid gap-4 md:grid-cols-2">
                  {entry.meanings.map((m, idx) => (
                    <Card key={`${m.partOfSpeech}-${idx}`} className="bg-surface-muted/30">
                      <CardHeader className="pb-2">
                        <CardTitle className="text-xs font-semibold uppercase tracking-wider text-accent">
                          {m.partOfSpeech}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-3">
                        <ol className="list-decimal space-y-2.5 pl-4 text-sm">
                          {m.definitions.map((d, dIdx) => (
                            <li key={dIdx} className="space-y-1">
                              <p className="text-foreground">{d.definition}</p>
                              {d.example && (
                                <p className="text-xs text-muted-foreground">
                                  {t.explore.dictionary.example}: &ldquo;{d.example}&rdquo;
                                </p>
                              )}
                              {d.synonyms.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                  <span className="text-[11px] text-muted-foreground">
                                    {t.explore.dictionary.synonyms}:
                                  </span>
                                  {d.synonyms.map((syn) => (
                                    <button
                                      key={syn}
                                      type="button"
                                      onClick={() => lookupWord(syn)}
                                      className="cursor-pointer rounded border border-border bg-surface px-1.5 py-0.5 text-[11px] text-foreground hover:border-accent"
                                    >
                                      {syn}
                                    </button>
                                  ))}
                                </div>
                              )}
                            </li>
                          ))}
                        </ol>
                      </CardContent>
                    </Card>
                  ))}
                </div>

                <p className="text-[11px] text-muted-foreground">
                  {dictProvider ? (
                    <>
                      {dictSourceUrl ? (
                        <a
                          href={dictSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-medium text-accent hover:underline"
                        >
                          {dictProvider}
                        </a>
                      ) : (
                        <span className="font-medium">{dictProvider}</span>
                      )}
                      {" · "}
                      {t.explore.dictionary.sourceNote}
                    </>
                  ) : (
                    t.explore.dictionary.sourceNote
                  )}
                </p>
              </article>
            )}
          </section>
        </TabsContent>

        {/* Tab 2: Open Library REST API */}
        <TabsContent value="books">
          <section aria-labelledby="books-heading" className="space-y-5">
            <h2 id="books-heading" className="sr-only">
              {t.explore.tabs.books}
            </h2>

            <Card>
              <CardContent className="space-y-3 pt-5">
                <form
                  role="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    searchBooks(bookQuery);
                  }}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
                    <Input
                      aria-label={t.explore.books.searchLabel}
                      value={bookQuery}
                      onChange={(e) => setBookQuery(e.target.value)}
                      placeholder={t.explore.books.placeholder}
                      className="pl-9"
                    />
                  </div>
                  <Button type="submit" variant="accent" loading={booksLoading}>
                    {t.explore.books.searchButton}
                  </Button>
                </form>

                <div className="flex flex-wrap items-center gap-1.5">
                  {t.explore.books.quickTopics.map((topic) => (
                    <button
                      key={topic}
                      type="button"
                      onClick={() => searchBooks(topic)}
                      className="cursor-pointer rounded-md border border-border bg-surface-muted/60 px-2.5 py-1 text-xs text-foreground transition-colors hover:border-accent"
                    >
                      {topic}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>

            {booksError && (
              <ErrorState
                title={booksError}
                onRetry={() => searchBooks(bookQuery)}
                retryLabel={t.common.actions.retry}
              />
            )}

            {!booksError && books.length === 0 && !booksLoading && (
              <Card>
                <EmptyState icon={BookOpen} title={t.explore.books.empty} />
              </Card>
            )}

            {books.length > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {books.map((book) => (
                    <article
                      key={book.key}
                      className="flex flex-col justify-between overflow-hidden rounded-xl border border-border bg-surface shadow-xs transition-colors hover:border-border-strong"
                    >
                      <div>
                        <div className="relative flex h-44 w-full items-center justify-center bg-surface-muted/60">
                          {book.coverUrl ? (
                            <Image
                              src={book.coverUrl}
                              alt={book.title}
                              fill
                              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                              className="object-contain p-2"
                            />
                          ) : (
                            <BookOpen className="size-8 text-subtle-foreground" />
                          )}
                        </div>
                        <div className="space-y-1.5 p-4">
                          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">
                            {book.title}
                          </h3>
                          <p className="truncate text-xs text-muted-foreground">
                            {book.authors.join(", ") || t.explore.books.unknownAuthor}
                          </p>
                          <div className="flex flex-wrap gap-1.5 pt-1 text-[11px] text-muted-foreground">
                            {book.firstPublishYear && (
                              <Badge variant="neutral">
                                {fmt(t.explore.books.firstPublished, { year: book.firstPublishYear })}
                              </Badge>
                            )}
                            {book.editionCount && (
                              <Badge variant="neutral">
                                {fmt(t.explore.books.editions, { n: book.editionCount })}
                              </Badge>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="border-t border-border px-4 py-2.5">
                        <a
                          href={book.openLibraryUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-accent hover:underline"
                        >
                          {t.explore.books.viewOnOpenLibrary}
                          <ExternalLink className="size-3" />
                        </a>
                      </div>
                    </article>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">{t.explore.books.sourceNote}</p>
              </div>
            )}
          </section>
        </TabsContent>
      </Tabs>
    </div>
  );
}
