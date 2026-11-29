"use client";

import * as React from "react";
import { Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ChoiceChip } from "@/components/ui/choice";
import { PageHeader } from "@/components/ui/states";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { LANGUAGES, languageName } from "@/lib/languages";
import { apiFetch, errorMessage } from "@/lib/api/client";
import {
  CEFR_LEVELS,
  GOALS,
  INTERESTS,
  LEARNING_STYLES,
  type CefrLevel,
  type ExplanationLanguage,
  type LearningPreferences,
  type LearningStyle,
  type LessonLength,
  type Profile,
  type Register,
} from "@/lib/types";

export function ProfileForm({
  initialProfile,
  initialPreferences,
}: {
  initialProfile: Profile;
  initialPreferences: LearningPreferences | null;
}) {
  const { t, locale } = useI18n();
  const [displayName, setDisplayName] = React.useState(initialProfile.displayName ?? "");
  const [nativeLanguage, setNativeLanguage] = React.useState(initialProfile.nativeLanguage ?? "tr");
  const [targetLanguage, setTargetLanguage] = React.useState(initialProfile.targetLanguage ?? "en");
  const [currentLevel, setCurrentLevel] = React.useState<CefrLevel>(initialProfile.currentLevel ?? "A2");
  const [targetLevel, setTargetLevel] = React.useState<CefrLevel>(initialProfile.targetLevel ?? "B2");

  const [goals, setGoals] = React.useState<string[]>(initialPreferences?.goals ?? []);
  const [customGoals, setCustomGoals] = React.useState<string[]>(initialPreferences?.customGoals ?? []);
  const [goalInput, setGoalInput] = React.useState("");

  const [interests, setInterests] = React.useState<string[]>(initialPreferences?.interests ?? []);
  const [customInterests, setCustomInterests] = React.useState<string[]>(initialPreferences?.customInterests ?? []);
  const [interestInput, setInterestInput] = React.useState("");

  const [dailyMinutes, setDailyMinutes] = React.useState(initialPreferences?.dailyMinutes ?? 15);
  const [lessonLength, setLessonLength] = React.useState<LessonLength>(initialPreferences?.lessonLength ?? "short");
  const [styles, setStyles] = React.useState<LearningStyle[]>(initialPreferences?.styles ?? ["examples", "exercises"]);
  const [register, setRegister] = React.useState<Register>(initialPreferences?.register ?? "mixed");
  const [explanationLanguage, setExplanationLanguage] = React.useState<ExplanationLanguage>(
    initialPreferences?.explanationLanguage ?? "native",
  );
  const [saving, setSaving] = React.useState(false);

  function toggle<T extends string>(list: T[], setter: React.Dispatch<React.SetStateAction<T[]>>, item: T) {
    setter((prev) => (prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (nativeLanguage === targetLanguage) {
      toast.error(t.onboarding.sameLanguageError);
      return;
    }
    setSaving(true);
    try {
      await apiFetch("/api/profile", {
        method: "PATCH",
        json: {
          displayName: displayName.trim() || undefined,
          nativeLanguage,
          targetLanguage,
          currentLevel,
          targetLevel,
          preferences: {
            goals,
            customGoals,
            interests,
            customInterests,
            dailyMinutes,
            lessonLength,
            styles: styles.length ? styles : ["examples"],
            register,
            explanationLanguage,
          },
        },
      });
      toast.success(t.settings.saveSuccess);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mx-auto max-w-4xl space-y-6">
      <PageHeader title={t.settings.profileTitle} description={t.settings.profileSubtitle} />

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.languagesCard}</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="pName">{t.settings.displayName}</Label>
            <Input id="pName" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pEmail">{t.settings.email}</Label>
            <Input id="pEmail" value={initialProfile.email ?? ""} disabled />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pNative">{t.onboarding.nativeLanguage}</Label>
            <NativeSelect id="pNative" value={nativeLanguage} onChange={(e) => setNativeLanguage(e.target.value)}>
              {LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {languageName(code, locale)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pTarget">{t.onboarding.targetLanguage}</Label>
            <NativeSelect id="pTarget" value={targetLanguage} onChange={(e) => setTargetLanguage(e.target.value)}>
              {LANGUAGES.map((code) => (
                <option key={code} value={code}>
                  {languageName(code, locale)}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pCurr">{t.onboarding.currentLevel}</Label>
            <NativeSelect
              id="pCurr"
              value={currentLevel}
              onChange={(e) => setCurrentLevel(e.target.value as CefrLevel)}
            >
              {CEFR_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t.common.levels[l]}
                </option>
              ))}
            </NativeSelect>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="pTgtLvl">{t.onboarding.targetLevel}</Label>
            <NativeSelect
              id="pTgtLvl"
              value={targetLevel}
              onChange={(e) => setTargetLevel(e.target.value as CefrLevel)}
            >
              {CEFR_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {t.common.levels[l]}
                </option>
              ))}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.goalsInterestsCard}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="space-y-2">
            <Label>{t.onboarding.summaryGoals}</Label>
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
              {customGoals.map((cg) => (
                <Badge key={cg} variant="accent" className="gap-1 py-1 pl-2.5 pr-1.5">
                  {cg}
                  <button type="button" onClick={() => setCustomGoals((p) => p.filter((x) => x !== cg))}>
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                placeholder={t.onboarding.customGoalPlaceholder}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const v = goalInput.trim();
                  if (v && !customGoals.includes(v)) setCustomGoals([...customGoals, v]);
                  setGoalInput("");
                }}
              >
                <Plus /> {t.common.actions.add}
              </Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label>{t.onboarding.summaryInterests}</Label>
            <div className="flex flex-wrap gap-1.5">
              {INTERESTS.map((i) => (
                <ChoiceChip
                  key={i}
                  selected={interests.includes(i)}
                  onToggle={() => toggle(interests, setInterests, i)}
                  className="px-2.5 py-1 text-xs"
                >
                  {t.common.interests[i]}
                </ChoiceChip>
              ))}
              {customInterests.map((ci) => (
                <Badge key={ci} variant="accent" className="gap-1 py-1 pl-2.5 pr-1.5">
                  {ci}
                  <button type="button" onClick={() => setCustomInterests((p) => p.filter((x) => x !== ci))}>
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
            </div>
            <div className="flex gap-2">
              <Input
                value={interestInput}
                onChange={(e) => setInterestInput(e.target.value)}
                placeholder={t.onboarding.customInterestPlaceholder}
              />
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  const v = interestInput.trim();
                  if (v && !customInterests.includes(v)) setCustomInterests([...customInterests, v]);
                  setInterestInput("");
                }}
              >
                <Plus /> {t.common.actions.add}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t.settings.styleCard}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <Label htmlFor="pMins">{t.onboarding.dailyMinutes}</Label>
              <NativeSelect
                id="pMins"
                value={dailyMinutes}
                onChange={(e) => setDailyMinutes(Number(e.target.value))}
              >
                {[10, 15, 20, 30, 45, 60].map((m) => (
                  <option key={m} value={m}>
                    {fmt(t.onboarding.minutesOption, { n: m })}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pLen">{t.onboarding.lessonLength}</Label>
              <NativeSelect
                id="pLen"
                value={lessonLength}
                onChange={(e) => setLessonLength(e.target.value as LessonLength)}
              >
                <option value="short">{t.onboarding.lessonLengthOptions.short.title}</option>
                <option value="detailed">{t.onboarding.lessonLengthOptions.detailed.title}</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pReg">{t.onboarding.registerLabel}</Label>
              <NativeSelect id="pReg" value={register} onChange={(e) => setRegister(e.target.value as Register)}>
                <option value="formal">{t.onboarding.registerOptions.formal.title}</option>
                <option value="informal">{t.onboarding.registerOptions.informal.title}</option>
                <option value="mixed">{t.onboarding.registerOptions.mixed.title}</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pExp">{t.onboarding.explanationLangLabel}</Label>
              <NativeSelect
                id="pExp"
                value={explanationLanguage}
                onChange={(e) => setExplanationLanguage(e.target.value as ExplanationLanguage)}
              >
                <option value="native">{t.onboarding.explanationLangOptions.native.title}</option>
                <option value="target">{t.onboarding.explanationLangOptions.target.title}</option>
              </NativeSelect>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>{t.onboarding.preferredStyles}</Label>
            <div className="flex flex-wrap gap-1.5">
              {LEARNING_STYLES.map((st) => (
                <ChoiceChip
                  key={st}
                  selected={styles.includes(st)}
                  onToggle={() => toggle(styles, setStyles, st)}
                  className="px-2.5 py-1 text-xs"
                >
                  {t.onboarding.styleOptions[st]}
                </ChoiceChip>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-xs text-muted-foreground">{t.settings.saveAndHint}</p>
        <Button type="submit" variant="accent" loading={saving} className="shrink-0">
          <Save /> {saving ? t.common.actions.saving : t.common.actions.save}
        </Button>
      </div>
    </form>
  );
}
