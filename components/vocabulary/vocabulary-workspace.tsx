"use client";

import * as React from "react";
import { BookMarked, FolderPlus, Layers, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { EmptyState, PageHeader } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { formatRelativeDate } from "@/lib/utils";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { ReviewSession } from "./review-session";
import type { VocabStatus, VocabularyCollection, VocabularyItem } from "@/lib/types";

export function VocabularyWorkspace({
  initialItems,
  initialCollections,
  targetLanguage,
  startInReview,
}: {
  initialItems: VocabularyItem[];
  initialCollections: VocabularyCollection[];
  targetLanguage: string;
  startInReview: boolean;
}) {
  const { t, locale } = useI18n();
  const [items, setItems] = React.useState<VocabularyItem[]>(initialItems);
  const [collections, setCollections] = React.useState<VocabularyCollection[]>(initialCollections);
  const [search, setSearch] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<VocabStatus | "">("");
  const [collectionFilter, setCollectionFilter] = React.useState("");
  const [reviewing, setReviewing] = React.useState(startInReview);

  const [addOpen, setAddOpen] = React.useState(false);
  const [colOpen, setColOpen] = React.useState(false);
  const [colName, setColName] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const [term, setTerm] = React.useState("");
  const [translation, setTranslation] = React.useState("");
  const [definition, setDefinition] = React.useState("");
  const [example, setExample] = React.useState("");
  const [notes, setNotes] = React.useState("");
  const [collectionId, setCollectionId] = React.useState("");

  const nowIso = new Date().toISOString();
  const dueItems = React.useMemo(() => items.filter((i) => i.dueAt <= nowIso), [items, nowIso]);

  const counts = React.useMemo(() => {
    const c: Record<VocabStatus, number> = { new: 0, learning: 0, review: 0, mastered: 0 };
    for (const i of items) c[i.status]++;
    return c;
  }, [items]);

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (collectionFilter && i.collectionId !== collectionFilter) return false;
      if (q) {
        return (
          i.term.toLowerCase().includes(q) ||
          i.translation.toLowerCase().includes(q) ||
          i.definition.toLowerCase().includes(q) ||
          i.examples.some((ex) => ex.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [items, search, statusFilter, collectionFilter]);

  async function addWord(e: React.FormEvent) {
    e.preventDefault();
    if (!term.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ item: VocabularyItem }>("/api/vocabulary", {
        method: "POST",
        json: {
          term,
          translation,
          definition,
          examples: example.trim() ? [example.trim()] : [],
          notes: notes.trim() || null,
          language: targetLanguage,
          source: "custom",
          collectionId: collectionId || null,
        },
      });
      setItems((prev) => [res.item, ...prev.filter((x) => x.id !== res.item.id)]);
      setTerm("");
      setTranslation("");
      setDefinition("");
      setExample("");
      setNotes("");
      setAddOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function addCollection(e: React.FormEvent) {
    e.preventDefault();
    if (!colName.trim()) return;
    setSaving(true);
    try {
      const res = await apiFetch<{ collection: VocabularyCollection }>("/api/vocabulary/collections", {
        method: "POST",
        json: { name: colName },
      });
      setCollections((prev) => [...prev.filter((c) => c.id !== res.collection.id), res.collection]);
      setColName("");
      setColOpen(false);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  }

  async function removeItem(id: string) {
    try {
      await apiFetch(`/api/vocabulary/${id}`, { method: "DELETE" });
      setItems((prev) => prev.filter((x) => x.id !== id));
    } catch (err) {
      toast.error(errorMessage(err, t));
    }
  }

  if (reviewing) {
    return (
      <div className="space-y-6">
        <PageHeader title={t.vocabulary.review.title} />
        <ReviewSession
          dueItems={dueItems}
          onReviewed={(updated) => setItems((prev) => prev.map((x) => (x.id === updated.id ? updated : x)))}
          onExit={() => setReviewing(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={t.vocabulary.title}
        description={t.vocabulary.subtitle}
        actions={
          <>
            <Button type="button" variant="secondary" size="sm" onClick={() => setColOpen(true)}>
              <FolderPlus /> {t.vocabulary.newCollection}
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => setAddOpen(true)}>
              <Plus /> {t.vocabulary.addWord}
            </Button>
            <Button
              type="button"
              variant="accent"
              size="sm"
              disabled={dueItems.length === 0}
              onClick={() => setReviewing(true)}
            >
              <Layers /> {fmt(t.vocabulary.startReview, { due: dueItems.length })}
            </Button>
          </>
        }
      />

      {/* Status counters */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {(["new", "learning", "review", "mastered"] as VocabStatus[]).map((st) => (
          <Card key={st}>
            <CardContent className="pt-4">
              <p className="text-xs text-muted-foreground">{t.vocabulary.statuses[st]}</p>
              <p className="mt-1 text-xl font-semibold text-foreground">{counts[st]}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.vocabulary.searchPlaceholder}
            className="pl-9"
          />
        </div>
        <NativeSelect
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as VocabStatus | "")}
          className="sm:w-44"
        >
          <option value="">{t.vocabulary.allStatuses}</option>
          {(["new", "learning", "review", "mastered"] as VocabStatus[]).map((st) => (
            <option key={st} value={st}>
              {t.vocabulary.statuses[st]}
            </option>
          ))}
        </NativeSelect>
        <NativeSelect
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          className="sm:w-48"
        >
          <option value="">{t.vocabulary.allCollections}</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </NativeSelect>
      </div>

      {/* Vocabulary list */}
      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={BookMarked}
            title={t.vocabulary.emptyTitle}
            description={t.vocabulary.emptyDesc}
            action={
              <Button type="button" variant="accent" size="sm" onClick={() => setAddOpen(true)}>
                <Plus /> {t.vocabulary.addWord}
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filtered.map((item) => {
            const isDue = item.dueAt <= nowIso;
            const col = collections.find((c) => c.id === item.collectionId);
            return (
              <Card key={item.id}>
                <CardContent className="flex h-full flex-col justify-between gap-3 pt-4">
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-foreground">{item.term}</h3>
                        <p className="text-sm font-medium text-accent">{item.translation}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge
                          variant={
                            item.status === "mastered" ? "success" : item.status === "review" ? "accent" : "neutral"
                          }
                        >
                          {t.vocabulary.statuses[item.status]}
                        </Badge>
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="ghost"
                          onClick={() => removeItem(item.id)}
                          aria-label={t.common.actions.delete}
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </div>

                    {item.definition && <p className="text-xs text-muted-foreground">{item.definition}</p>}
                    {item.examples[0] && (
                      <p className="rounded bg-surface-muted/60 px-2.5 py-1.5 text-xs text-foreground">
                        {item.examples[0]}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5 text-[11px] text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{t.vocabulary.sources[item.source]}</span>
                      {col && <Badge variant="outline">{col.name}</Badge>}
                    </div>
                    <span className={isDue ? "font-medium text-accent" : undefined}>
                      {isDue
                        ? t.vocabulary.dueNow
                        : fmt(t.vocabulary.nextReview, { when: formatRelativeDate(item.dueAt, locale) })}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Add Word Dialog */}
      <Dialog open={addOpen} onOpenChange={setAddOpen}>
        <DialogContent closeLabel={t.common.actions.close}>
          <DialogHeader>
            <DialogTitle>{t.vocabulary.addWord}</DialogTitle>
          </DialogHeader>
          <form onSubmit={addWord} className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="vTerm">{t.vocabulary.fields.term}</Label>
              <Input id="vTerm" required value={term} onChange={(e) => setTerm(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vTrans">{t.vocabulary.fields.translation}</Label>
              <Input id="vTrans" value={translation} onChange={(e) => setTranslation(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vDef">{t.vocabulary.fields.definition}</Label>
              <Input id="vDef" value={definition} onChange={(e) => setDefinition(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vEx">{t.vocabulary.fields.example}</Label>
              <Input id="vEx" value={example} onChange={(e) => setExample(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vCol">{t.vocabulary.fields.collection}</Label>
              <NativeSelect id="vCol" value={collectionId} onChange={(e) => setCollectionId(e.target.value)}>
                <option value="">{t.vocabulary.fields.noCollection}</option>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1">
              <Label htmlFor="vNotes">{t.vocabulary.fields.notes}</Label>
              <Textarea
                id="vNotes"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="min-h-[68px]"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setAddOpen(false)}>
                {t.common.actions.cancel}
              </Button>
              <Button type="submit" variant="accent" loading={saving}>
                {t.common.actions.save}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Add Collection Dialog */}
      <Dialog open={colOpen} onOpenChange={setColOpen}>
        <DialogContent closeLabel={t.common.actions.close}>
          <DialogHeader>
            <DialogTitle>{t.vocabulary.newCollection}</DialogTitle>
          </DialogHeader>
          <form onSubmit={addCollection} className="space-y-3">
            <Input
              required
              value={colName}
              onChange={(e) => setColName(e.target.value)}
              placeholder={t.vocabulary.collectionPlaceholder}
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setColOpen(false)}>
                {t.common.actions.cancel}
              </Button>
              <Button type="submit" variant="accent" loading={saving}>
                {t.common.actions.add}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
