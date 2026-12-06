"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Loader2, Plus, Sparkles, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress, ErrorState } from "@/components/ui/states";
import { ChoiceChip, OptionCard } from "@/components/ui/choice";
import { Switch } from "@/components/ui/primitives";
import { useI18n } from "@/lib/i18n/client";
import { fmt } from "@/lib/i18n/config";
import { LANGUAGES, languageName } from "@/lib/languages";
import { apiFetch, errorMessage } from "@/lib/api/client";
import type { CurriculumOutline } from "@/lib/ai/schemas";
import type { RawCurriculumNode } from "@/lib/services/progression";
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

const DAILY_OPTIONS = [10, 15, 20, 30, 45, 60];

export function OnboardingWizard({
  initialProfile,
  initialPreferences,
  hasActivePath,
}: {
  initialProfile: Profile;
  initialPreferences: LearningPreferences | null;
  hasActivePath: boolean;
}) {
  const { t, locale } = useI18n();
  const router = useRouter();

  const [step, setStep] = React.useState(0);
  const [nativeLanguage, setNativeLanguage] = React.useState(initialProfile.nativeLanguage ?? (locale === "tr" ? "tr" : "en"));
  const [targetLanguage, setTargetLanguage] = React.useState(initialProfile.targetLanguage ?? (locale === "tr" ? "en" : "es"));
  const [currentLevel, setCurrentLevel] = React.useState<CefrLevel>(initialProfile.currentLevel ?? "A2");
  const [targetLevel, setTargetLevel] = React.useState<CefrLevel>(initialProfile.targetLevel ?? "B2");
  const [levelUnknown, setLevelUnknown] = React.useState(initialPreferences?.levelUnknown ?? false);

  const [goals, setGoals] = React.useState<string[]>(initialPreferences?.goals ?? ["everyday"]);
  const [customGoals, setCustomGoals] = React.useState<string[]>(initialPreferences?.customGoals ?? []);
  const [customGoalInput, setCustomGoalInput] = React.useState("");

  const [interests, setInterests] = React.useState<string[]>(initialPreferences?.interests ?? ["technology"]);
  const [customInterests, setCustomInterests] = React.useState<string[]>(initialPreferences?.customInterests ?? []);
  const [customInterestInput, setCustomInterestInput] = React.useState("");

  const [dailyMinutes, setDailyMinutes] = React.useState<number>(initialPreferences?.dailyMinutes ?? 15);
  const [lessonLength, setLessonLength] = React.useState<LessonLength>(initialPreferences?.lessonLength ?? "short");
  const [styles, setStyles] = React.useState<LearningStyle[]>(initialPreferences?.styles ?? ["examples", "exercises"]);
  const [register, setRegister] = React.useState<Register>(initialPreferences?.register ?? "mixed");
  const [explanationLanguage, setExplanationLanguage] = React.useState<ExplanationLanguage>(
    initialPreferences?.explanationLanguage ?? "native",
  );

  const [validationError, setValidationError] = React.useState<string | null>(null);
  const [generating, setGenerating] = React.useState(false);
  const [generateError, setGenerateError] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<"idle" | "planning" | "stages" | "finalizing" | "done" | "error">("idle");
  const [outline, setOutline] = React.useState<CurriculumOutline | null>(null);
  const [stageNodes, setStageNodes] = React.useState<Record<number, RawCurriculumNode[]>>({});
  const [activeStageIndex, setActiveStageIndex] = React.useState(0);
  const [lastModelUsed, setLastModelUsed] = React.useState<string | null>(null);

  const outlineRef = React.useRef<CurriculumOutline | null>(null);
  const stageNodesRef = React.useRef<Record<number, RawCurriculumNode[]>>({});
  const sourceRef = React.useRef<"ai" | "demo">("ai");

  function toggle<T extends string>(list: T[], setter: React.Dispatch<React.SetStateAction<T[]>>, value: T) {
    setter((prev) => (prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]));
  }

  function addCustomItem(
    raw: string,
    clear: () => void,
    list: string[],
    setter: React.Dispatch<React.SetStateAction<string[]>>,
  ) {
    const clean = raw.trim().slice(0, 80);
    if (!clean) return;
    if (!list.some((x) => x.toLowerCase() === clean.toLowerCase())) {
      setter([...list, clean]);
    }
    clear();
  }

  function validateStep(index: number): boolean {
    setValidationError(null);
    if (index === 0 && nativeLanguage === targetLanguage) {
      setValidationError(t.onboarding.sameLanguageError);
      return false;
    }
    if (index === 1 && goals.length + customGoals.length === 0) {
      setValidationError(t.onboarding.selectAtLeastOneGoal);
      return false;
    }
    if (index === 2 && interests.length + customInterests.length === 0) {
      setValidationError(t.onboarding.selectAtLeastOneInterest);
      return false;
    }
    return true;
  }

  function nextStep() {
    if (!validateStep(step)) return;
    setStep((s) => Math.min(4, s + 1));
  }

  async function runGeneration(resume = false) {
    setGenerateError(null);
    setGenerating(true);

    if (!resume) {
      outlineRef.current = null;
      stageNodesRef.current = {};
      sourceRef.current = "ai";
      setOutline(null);
      setStageNodes({});
      setActiveStageIndex(0);
      setLastModelUsed(null);
    }

    try {
      let currentOutline = outlineRef.current;
      let currentSource = sourceRef.current;

      // Step 1: Design high-level outline & stage titles
      if (!currentOutline) {
        setPhase("planning");
        const planRes = await apiFetch<{
          outline: CurriculumOutline;
          source: "ai" | "demo";
          model: string | null;
        }>("/api/curriculum/generate/plan", {
          method: "POST",
          json: {
            nativeLanguage,
            targetLanguage,
            currentLevel: levelUnknown ? "A1" : currentLevel,
            targetLevel,
            levelUnknown,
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
        });
        currentOutline = planRes.outline;
        currentSource = planRes.source;
        outlineRef.current = currentOutline;
        sourceRef.current = currentSource;
        setOutline(currentOutline);
        if (planRes.model) setLastModelUsed(planRes.model);
      }

      // Step 2: Generate each stage sequentially so headings & units appear live
      setPhase("stages");
      for (let i = 0; i < currentOutline.stages.length; i++) {
        if (resume && stageNodesRef.current[i]?.length) {
          continue;
        }
        setActiveStageIndex(i);
        const previousNodes = Object.keys(stageNodesRef.current)
          .map(Number)
          .sort((a, b) => a - b)
          .flatMap((idx) => stageNodesRef.current[idx] ?? [])
          .map((n) => ({
            key: n.key,
            title: n.title,
            stageKey: n.stageKey,
            branchKey: n.branchKey,
          }));

        const stageRes = await apiFetch<{
          stageIndex: number;
          stageTitle: string;
          nodes: RawCurriculumNode[];
          source: "ai" | "demo";
          model: string | null;
        }>("/api/curriculum/generate/stage", {
          method: "POST",
          json: {
            outline: currentOutline,
            stageIndex: i,
            previousNodes,
          },
        });

        stageNodesRef.current = {
          ...stageNodesRef.current,
          [i]: stageRes.nodes,
        };
        setStageNodes(stageNodesRef.current);
        if (stageRes.model) setLastModelUsed(stageRes.model);
      }

      // Step 3: Normalize & persist the completed curriculum
      setPhase("finalizing");
      const allNodes = currentOutline.stages.flatMap((_, idx) => stageNodesRef.current[idx] ?? []);
      await apiFetch("/api/curriculum/generate/finalize", {
        method: "POST",
        json: {
          reset: hasActivePath,
          outline: currentOutline,
          nodes: allNodes,
          source: currentSource,
        },
      });

      setPhase("done");
      router.push("/path");
      router.refresh();
    } catch (err) {
      setPhase("error");
      setGenerateError(errorMessage(err, t));
    } finally {
      setGenerating(false);
    }
  }

  function resetBuilder() {
    outlineRef.current = null;
    stageNodesRef.current = {};
    setPhase("idle");
    setOutline(null);
    setStageNodes({});
    setGenerateError(null);
  }

  const totalSteps = 5;
  const pct = ((step + 1) / totalSteps) * 100;

  const totalStages = outline?.stages.length ?? 3;
  const completedStagesCount = outline
    ? outline.stages.filter((_, idx) => (stageNodes[idx]?.length ?? 0) > 0).length
    : 0;
  const liveProgressPct =
    phase === "planning"
      ? 12
      : phase === "stages"
        ? Math.min(90, 20 + Math.round((completedStagesCount / Math.max(1, totalStages)) * 70))
        : phase === "finalizing"
          ? 95
          : phase === "done"
            ? 100
            : Math.max(12, Math.round((completedStagesCount / Math.max(1, totalStages)) * 85));

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{fmt(t.onboarding.stepOf, { current: step + 1, total: totalSteps })}</span>
          <span>{t.onboarding.steps[step]}</span>
        </div>
        <Progress value={pct} label={t.onboarding.title} />
      </div>

      {hasActivePath && (
        <div className="rounded-lg border border-border bg-surface-muted/70 px-4 py-3 text-xs text-muted-foreground">
          {t.onboarding.alreadyHasPathNote}
        </div>
      )}

      {generating || phase !== "idle" ? (
        <Card className="p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-2xl border-2 border-accent/30 bg-accent-soft text-accent">
                {phase === "done" ? (
                  <Check className="size-5 text-success" />
                ) : (
                  <Loader2 className={`size-5 ${generating ? "animate-spin" : ""}`} />
                )}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-foreground">{t.onboarding.liveProgressTitle}</h2>
                <p className="text-xs text-muted-foreground">
                  {phase === "planning"
                    ? t.onboarding.stagePlanStep
                    : phase === "stages"
                      ? fmt(t.onboarding.stageBuilding, { current: activeStageIndex + 1, total: totalStages })
                      : phase === "finalizing"
                        ? t.onboarding.stageSaving
                        : phase === "done"
                          ? t.onboarding.openPathButton
                          : `${languageName(nativeLanguage, locale)} → ${languageName(targetLanguage, locale)}`}
                </p>
              </div>
            </div>

            {lastModelUsed && (
              <Badge variant="neutral" className="font-mono text-[11px]">
                {fmt(t.onboarding.generatedByModel, { model: lastModelUsed })}
              </Badge>
            )}
          </div>

          <Progress value={liveProgressPct} label={t.onboarding.liveProgressTitle} />

          {outline && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-accent/30 bg-accent-soft/40 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-base font-extrabold text-foreground">{outline.title}</h3>
                  <Badge variant="accent">
                    {outline.startingLevel} → {outline.targetLevel}
                  </Badge>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{outline.description}</p>
              </div>

              <div className="space-y-3">
                {outline.stages.map((st, idx) => {
                  const units = stageNodes[idx] ?? [];
                  const isCompleted = units.length > 0;
                  const isActive = generating && phase === "stages" && activeStageIndex === idx;

                  return (
                    <div
                      key={st.stageKey}
                      className={`rounded-2xl border-2 p-4 transition-colors ${
                        isCompleted
                          ? "border-success/40 bg-success-soft/20"
                          : isActive
                            ? "border-accent/50 bg-accent-soft/20"
                            : "border-border bg-surface-muted/30"
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          {isCompleted ? (
                            <span className="flex size-6 items-center justify-center rounded-full bg-success text-white">
                              <Check className="size-3.5" />
                            </span>
                          ) : isActive ? (
                            <Loader2 className="size-5 animate-spin text-accent" />
                          ) : (
                            <span className="flex size-6 items-center justify-center rounded-full border-2 border-border text-xs font-bold text-muted-foreground">
                              {idx + 1}
                            </span>
                          )}
                          <div>
                            <p className="text-sm font-extrabold text-foreground">{st.stageTitle}</p>
                            <p className="text-xs text-muted-foreground">{st.focus}</p>
                          </div>
                        </div>

                        <Badge variant={isCompleted ? "success" : isActive ? "accent" : "neutral"}>
                          {isCompleted
                            ? fmt(t.onboarding.stageDoneCount, { n: units.length })
                            : isActive
                              ? t.onboarding.stageGenerating
                              : t.onboarding.stageWaiting}
                        </Badge>
                      </div>

                      {units.length > 0 && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          {units.map((u) => (
                            <div
                              key={u.key}
                              className="flex items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-xs"
                            >
                              <span className="truncate font-bold text-foreground">{u.title}</span>
                              <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                                {u.difficulty} · {u.estimatedMinutes}m
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {phase === "error" && generateError && (
            <div className="space-y-3">
              <ErrorState title={t.onboarding.generateErrorTitle} description={generateError} />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="ghost" onClick={resetBuilder}>
                  <ArrowLeft /> {t.common.actions.back}
                </Button>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="secondary" onClick={() => runGeneration(false)}>
                    {t.onboarding.generateRetry}
                  </Button>
                  {outline && (
                    <Button type="button" variant="accent" onClick={() => runGeneration(true)}>
                      <Sparkles /> {t.onboarding.resumeButton}
                    </Button>
                  )}
                </div>
              </div>
            </div>
          )}
        </Card>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16 }}
          >
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">
                  {step === 0 && t.onboarding.step1Title}
                  {step === 1 && t.onboarding.step2Title}
                  {step === 2 && t.onboarding.step3Title}
                  {step === 3 && t.onboarding.step4Title}
                  {step === 4 && t.onboarding.step5Title}
                </CardTitle>
                <CardDescription>
                  {step === 0 && t.onboarding.step1Desc}
                  {step === 1 && t.onboarding.step2Desc}
                  {step === 2 && t.onboarding.step3Desc}
                  {step === 3 && t.onboarding.step4Desc}
                  {step === 4 && t.onboarding.step5Desc}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-5">
                {validationError && <ErrorState title={validationError} />}
                {generateError && (
                  <ErrorState
                    title={t.onboarding.generateErrorTitle}
                    description={generateError}
                    onRetry={() => runGeneration(false)}
                    retryLabel={t.onboarding.generateRetry}
                  />
                )}

                {/* STEP 1: Languages & Level */}
                {step === 0 && (
                  <div className="space-y-5">
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="nativeLang">{t.onboarding.nativeLanguage}</Label>
                        <NativeSelect
                          id="nativeLang"
                          value={nativeLanguage}
                          onChange={(e) => setNativeLanguage(e.target.value)}
                        >
                          {LANGUAGES.map((code) => (
                            <option key={code} value={code}>
                              {languageName(code, locale)}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="targetLang">{t.onboarding.targetLanguage}</Label>
                        <NativeSelect
                          id="targetLang"
                          value={targetLanguage}
                          onChange={(e) => setTargetLanguage(e.target.value)}
                        >
                          {LANGUAGES.map((code) => (
                            <option key={code} value={code}>
                              {languageName(code, locale)}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-surface-muted/50 px-3.5 py-3">
                      <Label htmlFor="levelUnknown" className="cursor-pointer text-sm font-normal">
                        {t.onboarding.levelUnknownToggle}
                      </Label>
                      <Switch id="levelUnknown" checked={levelUnknown} onCheckedChange={setLevelUnknown} />
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="currentLvl">{t.onboarding.currentLevel}</Label>
                        <NativeSelect
                          id="currentLvl"
                          disabled={levelUnknown}
                          value={levelUnknown ? "A1" : currentLevel}
                          onChange={(e) => setCurrentLevel(e.target.value as CefrLevel)}
                        >
                          {CEFR_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {t.common.levels[lvl]}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="targetLvl">{t.onboarding.targetLevel}</Label>
                        <NativeSelect
                          id="targetLvl"
                          value={targetLevel}
                          onChange={(e) => setTargetLevel(e.target.value as CefrLevel)}
                        >
                          {CEFR_LEVELS.map((lvl) => (
                            <option key={lvl} value={lvl}>
                              {t.common.levels[lvl]}
                            </option>
                          ))}
                        </NativeSelect>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: Goals */}
                {step === 1 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {GOALS.map((g) => (
                        <ChoiceChip key={g} selected={goals.includes(g)} onToggle={() => toggle(goals, setGoals, g)}>
                          {t.common.goals[g]}
                        </ChoiceChip>
                      ))}
                      {customGoals.map((cg) => (
                        <Badge key={cg} variant="accent" className="gap-1.5 py-1.5 pl-3 pr-2 text-xs">
                          {cg}
                          <button
                            type="button"
                            onClick={() => setCustomGoals((p) => p.filter((x) => x !== cg))}
                            className="rounded-full p-0.5 hover:bg-black/10"
                            aria-label={t.common.actions.delete}
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <Input
                        value={customGoalInput}
                        onChange={(e) => setCustomGoalInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomItem(customGoalInput, () => setCustomGoalInput(""), customGoals, setCustomGoals);
                          }
                        }}
                        placeholder={t.onboarding.customGoalPlaceholder}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          addCustomItem(customGoalInput, () => setCustomGoalInput(""), customGoals, setCustomGoals)
                        }
                      >
                        <Plus /> {t.onboarding.addCustom}
                      </Button>
                    </div>
                  </div>
                )}

                {/* STEP 3: Interests */}
                {step === 2 && (
                  <div className="space-y-4">
                    <div className="flex flex-wrap gap-2">
                      {INTERESTS.map((intr) => (
                        <ChoiceChip
                          key={intr}
                          selected={interests.includes(intr)}
                          onToggle={() => toggle(interests, setInterests, intr)}
                        >
                          {t.common.interests[intr]}
                        </ChoiceChip>
                      ))}
                      {customInterests.map((ci) => (
                        <Badge key={ci} variant="accent" className="gap-1.5 py-1.5 pl-3 pr-2 text-xs">
                          {ci}
                          <button
                            type="button"
                            onClick={() => setCustomInterests((p) => p.filter((x) => x !== ci))}
                            className="rounded-full p-0.5 hover:bg-black/10"
                            aria-label={t.common.actions.delete}
                          >
                            <X className="size-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>

                    <div className="flex gap-2">
                      <Input
                        value={customInterestInput}
                        onChange={(e) => setCustomInterestInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            addCustomItem(
                              customInterestInput,
                              () => setCustomInterestInput(""),
                              customInterests,
                              setCustomInterests,
                            );
                          }
                        }}
                        placeholder={t.onboarding.customInterestPlaceholder}
                      />
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={() =>
                          addCustomItem(
                            customInterestInput,
                            () => setCustomInterestInput(""),
                            customInterests,
                            setCustomInterests,
                          )
                        }
                      >
                        <Plus /> {t.onboarding.addCustom}
                      </Button>
                    </div>
                  </div>
                )}

                {/* STEP 4: Preferences */}
                {step === 3 && (
                  <div className="space-y-5">
                    <div className="space-y-2">
                      <Label>{t.onboarding.dailyMinutes}</Label>
                      <div className="flex flex-wrap gap-2">
                        {DAILY_OPTIONS.map((m) => (
                          <ChoiceChip key={m} selected={dailyMinutes === m} onToggle={() => setDailyMinutes(m)}>
                            {fmt(t.onboarding.minutesOption, { n: m })}
                          </ChoiceChip>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t.onboarding.lessonLength}</Label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(["short", "detailed"] as const).map((len) => (
                          <OptionCard
                            key={len}
                            selected={lessonLength === len}
                            onSelect={() => setLessonLength(len)}
                            title={t.onboarding.lessonLengthOptions[len].title}
                            description={t.onboarding.lessonLengthOptions[len].desc}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t.onboarding.preferredStyles}</Label>
                      <div className="flex flex-wrap gap-2">
                        {LEARNING_STYLES.map((st) => (
                          <ChoiceChip key={st} selected={styles.includes(st)} onToggle={() => toggle(styles, setStyles, st)}>
                            {t.onboarding.styleOptions[st]}
                          </ChoiceChip>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t.onboarding.registerLabel}</Label>
                      <div className="grid gap-2.5 sm:grid-cols-3">
                        {(["formal", "informal", "mixed"] as const).map((reg) => (
                          <OptionCard
                            key={reg}
                            selected={register === reg}
                            onSelect={() => setRegister(reg)}
                            title={t.onboarding.registerOptions[reg].title}
                            description={t.onboarding.registerOptions[reg].desc}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>{t.onboarding.explanationLangLabel}</Label>
                      <div className="grid gap-2.5 sm:grid-cols-2">
                        {(["native", "target"] as const).map((el) => (
                          <OptionCard
                            key={el}
                            selected={explanationLanguage === el}
                            onSelect={() => setExplanationLanguage(el)}
                            title={t.onboarding.explanationLangOptions[el].title}
                            description={t.onboarding.explanationLangOptions[el].desc}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 5: Summary */}
                {step === 4 && (
                  <div className="space-y-4">
                    <dl className="grid gap-3 rounded-xl border border-border bg-surface-muted/40 p-4 text-sm sm:grid-cols-2">
                      <div>
                        <dt className="text-xs text-muted-foreground">{t.onboarding.summaryLanguages}</dt>
                        <dd className="mt-0.5 font-medium">
                          {languageName(nativeLanguage, locale)} → {languageName(targetLanguage, locale)}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">{t.onboarding.summaryLevels}</dt>
                        <dd className="mt-0.5 font-medium">
                          {levelUnknown ? t.common.levels.unknown : currentLevel} → {targetLevel}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">{t.onboarding.summarySchedule}</dt>
                        <dd className="mt-0.5 font-medium">
                          {fmt(t.onboarding.minutesOption, { n: dailyMinutes })} ·{" "}
                          {t.onboarding.lessonLengthOptions[lessonLength].title}
                        </dd>
                      </div>
                      <div>
                        <dt className="text-xs text-muted-foreground">{t.onboarding.registerLabel}</dt>
                        <dd className="mt-0.5 font-medium">{t.onboarding.registerOptions[register].title}</dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">{t.onboarding.summaryGoals}</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {goals.map((g) => (
                            <Badge key={g}>{t.common.goals[g as keyof typeof t.common.goals] ?? g}</Badge>
                          ))}
                          {customGoals.map((g) => (
                            <Badge key={g} variant="accent">
                              {g}
                            </Badge>
                          ))}
                        </dd>
                      </div>
                      <div className="sm:col-span-2">
                        <dt className="text-xs text-muted-foreground">{t.onboarding.summaryInterests}</dt>
                        <dd className="mt-1 flex flex-wrap gap-1.5">
                          {interests.map((i) => (
                            <Badge key={i}>{t.common.interests[i as keyof typeof t.common.interests] ?? i}</Badge>
                          ))}
                          {customInterests.map((i) => (
                            <Badge key={i} variant="accent">
                              {i}
                            </Badge>
                          ))}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}

                <div className="flex items-center justify-between border-t border-border pt-4">
                  <Button
                    type="button"
                    variant="ghost"
                    disabled={step === 0}
                    onClick={() => setStep((s) => Math.max(0, s - 1))}
                  >
                    <ArrowLeft /> {t.common.actions.back}
                  </Button>

                  {step < 4 ? (
                    <Button type="button" variant="primary" onClick={nextStep}>
                      {t.common.actions.next} <ArrowRight />
                    </Button>
                  ) : (
                    <Button type="button" variant="accent" onClick={() => runGeneration(false)}>
                      <Sparkles /> {t.onboarding.generateButton}
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
