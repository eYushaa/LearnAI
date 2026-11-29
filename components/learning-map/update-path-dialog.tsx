"use client";

import * as React from "react";
import { Plus, Sparkles, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ChoiceChip } from "@/components/ui/choice";
import { ErrorState } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { apiFetch, errorMessage, newIdempotencyKey } from "@/lib/api/client";
import { GOALS, INTERESTS, type LearningPath, type LearningPreferences, type NodeWithState, type PathProgressSummary } from "@/lib/types";

export function UpdatePathDialog({
  open,
  onOpenChange,
  preferences,
  onUpdated,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  preferences: LearningPreferences | null;
  onUpdated: (payload: { path: LearningPath; nodes: NodeWithState[]; summary: PathProgressSummary }) => void;
}) {
  const { t } = useI18n();
  const [goals, setGoals] = React.useState<string[]>(preferences?.goals ?? []);
  const [interests, setInterests] = React.useState<string[]>(preferences?.interests ?? []);
  const [customInterests, setCustomInterests] = React.useState<string[]>(preferences?.customInterests ?? []);
  const [newInterest, setNewInterest] = React.useState("");
  const [note, setNote] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const idemKeyRef = React.useRef(newIdempotencyKey());

  React.useEffect(() => {
    if (open) {
      setGoals(preferences?.goals ?? []);
      setInterests(preferences?.interests ?? []);
      setCustomInterests(preferences?.customInterests ?? []);
      setError(null);
      idemKeyRef.current = newIdempotencyKey();
    }
  }, [open, preferences]);

  function toggle(list: string[], setter: React.Dispatch<React.SetStateAction<string[]>>, item: string) {
    setter((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  }

  function addCustom() {
    const clean = newInterest.trim().slice(0, 80);
    if (!clean) return;
    if (!customInterests.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setCustomInterests((p) => [...p, clean]);
    }
    setNewInterest("");
  }

  async function submit() {
    setError(null);
    setLoading(true);
    try {
      const data = await apiFetch<{ path: LearningPath; nodes: NodeWithState[]; summary: PathProgressSummary }>(
        "/api/curriculum/update",
        {
          method: "POST",
          headers: { "Idempotency-Key": idemKeyRef.current },
          json: {
            idempotencyKey: idemKeyRef.current,
            goals,
            interests,
            customInterests,
            note,
          },
        },
      );
      toast.success(fmt(t.path.updateSuccess, { v: data.path.currentVersion }));
      onUpdated(data);
      onOpenChange(false);
    } catch (err) {
      setError(errorMessage(err, t));
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" closeLabel={t.common.actions.close}>
        <DialogHeader>
          <DialogTitle>{t.path.updateDialogTitle}</DialogTitle>
          <DialogDescription>{t.path.updateDialogDesc}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {error && <ErrorState title={error} />}

          <div className="space-y-2">
            <Label>{t.path.updateInterestsLabel}</Label>
            <div className="flex flex-wrap gap-1.5">
              {INTERESTS.map((intr) => (
                <ChoiceChip
                  key={intr}
                  selected={interests.includes(intr)}
                  onToggle={() => toggle(interests, setInterests, intr)}
                  className="px-2.5 py-1 text-xs"
                >
                  {t.common.interests[intr]}
                </ChoiceChip>
              ))}
              {customInterests.map((ci) => (
                <Badge key={ci} variant="accent" className="gap-1 py-1 pl-2.5 pr-1.5">
                  {ci}
                  <button
                    type="button"
                    onClick={() => setCustomInterests((p) => p.filter((x) => x !== ci))}
                    aria-label={t.common.actions.delete}
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2 pt-1">
              <Input
                value={newInterest}
                onChange={(e) => setNewInterest(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustom();
                  }
                }}
                placeholder={t.onboarding.customInterestPlaceholder}
              />
              <Button type="button" variant="secondary" size="sm" onClick={addCustom}>
                <Plus /> {t.common.actions.add}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t.path.updateGoalsLabel}</Label>
            <div className="flex flex-wrap gap-1.5">
              {GOALS.map((g) => (
                <ChoiceChip
                  key={g}
                  selected={goals.includes(g)}
                  onToggle={() => toggle(goals, setGoals, g)}
                  className="px-2.5 py-1 text-xs"
                >
                  {t.common.goals[g]}
                </ChoiceChip>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="updateNote">{t.path.updateNoteLabel}</Label>
            <Textarea
              id="updateNote"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.path.updateNotePlaceholder}
              className="min-h-[76px]"
            />
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
            {t.common.actions.cancel}
          </Button>
          <Button type="button" variant="accent" loading={loading} onClick={submit}>
            <Sparkles /> {loading ? t.path.updating : t.path.updatePath}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
