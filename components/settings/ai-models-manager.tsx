"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Cpu,
  KeyRound,
  Plus,
  Power,
  Trash2,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { apiFetch, errorMessage } from "@/lib/api/client";
import { fmt } from "@/lib/i18n/config";
import { useI18n } from "@/lib/i18n/client";
import type { PublicAIModelEndpoint } from "@/lib/ai/models-pure";

interface Preset {
  name: string;
  baseUrl: string;
  modelPlaceholder: string;
  defaultModel: string;
}

const PRESETS: Preset[] = [
  {
    name: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    modelPlaceholder: "google/gemini-2.5-flash",
    defaultModel: "google/gemini-2.5-flash",
  },
  {
    name: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    modelPlaceholder: "llama-3.3-70b-versatile",
    defaultModel: "llama-3.3-70b-versatile",
  },
  {
    name: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    modelPlaceholder: "gemini-2.5-flash",
    defaultModel: "gemini-2.5-flash",
  },
  {
    name: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    modelPlaceholder: "gpt-4o-mini",
    defaultModel: "gpt-4o-mini",
  },
  {
    name: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    modelPlaceholder: "deepseek-chat",
    defaultModel: "deepseek-chat",
  },
  {
    name: "Ollama (Yerel)",
    baseUrl: "http://localhost:11434/v1",
    modelPlaceholder: "llama3.1:8b",
    defaultModel: "llama3.1:8b",
  },
];

interface TestStatus {
  ok: boolean;
  latencyMs: number;
  status?: number;
  message: string;
}

interface ApiModelsPayload {
  userModels: PublicAIModelEndpoint[];
  envModels: PublicAIModelEndpoint[];
  activeChain: PublicAIModelEndpoint[];
}

export function AIModelsManager({
  initialUserModels,
  initialEnvModels,
}: {
  initialUserModels: PublicAIModelEndpoint[];
  initialEnvModels: PublicAIModelEndpoint[];
}) {
  const { t } = useI18n();
  const router = useRouter();

  const [userModels, setUserModels] = React.useState<PublicAIModelEndpoint[]>(initialUserModels);
  const [envModels, setEnvModels] = React.useState<PublicAIModelEndpoint[]>(initialEnvModels);
  const [busyId, setBusyId] = React.useState<string | null>(null);
  const [testingId, setTestingId] = React.useState<string | null>(null);
  const [testResults, setTestResults] = React.useState<Record<string, TestStatus>>({});

  // Add model form state
  const [label, setLabel] = React.useState("");
  const [baseUrl, setBaseUrl] = React.useState(PRESETS[0]!.baseUrl);
  const [model, setModel] = React.useState("");
  const [modelPlaceholder, setModelPlaceholder] = React.useState(PRESETS[0]!.modelPlaceholder);
  const [apiKey, setApiKey] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);
  const [testingDraft, setTestingDraft] = React.useState(false);
  const [draftTest, setDraftTest] = React.useState<TestStatus | null>(null);

  // Compute exact priority rank (#1, #2, ...) across enabled user models + env models.
  const priorityMap = React.useMemo(() => {
    const map = new Map<string, number>();
    const seen = new Set<string>();
    let rank = 1;
    for (const item of [...userModels.filter((m) => m.enabled), ...envModels]) {
      const k = `${item.baseUrl.toLowerCase()}|${item.model}`;
      if (seen.has(k)) continue;
      seen.add(k);
      map.set(item.id, rank++);
    }
    return map;
  }, [userModels, envModels]);

  const totalActive = priorityMap.size;
  const primaryModel =
    userModels.find((m) => m.enabled) ?? envModels[0] ?? null;

  function applyPayload(payload: ApiModelsPayload) {
    setUserModels(payload.userModels);
    setEnvModels(payload.envModels);
    router.refresh();
  }

  function applyPreset(preset: Preset) {
    setBaseUrl(preset.baseUrl);
    setModel(preset.defaultModel);
    setModelPlaceholder(preset.modelPlaceholder);
    setLabel(`${preset.name} · ${preset.defaultModel}`);
    setDraftTest(null);
  }

  async function handleAddModel(e: React.FormEvent) {
    e.preventDefault();
    if (!baseUrl.trim() || !model.trim() || submitting) return;
    setSubmitting(true);
    try {
      const payload = await apiFetch<ApiModelsPayload>("/api/ai/models", {
        method: "POST",
        json: {
          label: label.trim() || undefined,
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          apiKey: apiKey.trim() || undefined,
          enabled: true,
        },
      });
      applyPayload(payload);
      setLabel("");
      setModel("");
      setApiKey("");
      setDraftTest(null);
      toast.success(t.settings.aiAddedToast);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setSubmitting(false);
    }
  }

  async function handleTestDraft() {
    if (!baseUrl.trim() || !model.trim() || testingDraft) return;
    setTestingDraft(true);
    setDraftTest(null);
    try {
      const res = await apiFetch<TestStatus & { model: string }>("/api/ai/models/test", {
        method: "POST",
        json: {
          baseUrl: baseUrl.trim(),
          model: model.trim(),
          apiKey: apiKey.trim() || undefined,
        },
      });
      setDraftTest(res);
      if (res.ok) {
        toast.success(fmt(t.settings.aiTestSuccessToast, { model: res.model, ms: res.latencyMs }));
      } else {
        toast.error(fmt(t.settings.aiTestFailToast, { model: model.trim(), msg: res.message }));
      }
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setTestingDraft(false);
    }
  }

  async function handleMove(index: number, direction: -1 | 1) {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= userModels.length) return;
    const nextOrder = userModels.map((m) => m.id);
    const [moved] = nextOrder.splice(index, 1);
    nextOrder.splice(targetIdx, 0, moved!);
    setBusyId(moved!);
    try {
      const payload = await apiFetch<ApiModelsPayload>("/api/ai/models", {
        method: "PATCH",
        json: { order: nextOrder },
      });
      applyPayload(payload);
      toast.success(t.settings.aiUpdatedToast);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusyId(null);
    }
  }

  async function handleToggleEnabled(item: PublicAIModelEndpoint) {
    setBusyId(item.id);
    try {
      const payload = await apiFetch<ApiModelsPayload>("/api/ai/models", {
        method: "PATCH",
        json: { id: item.id, enabled: !item.enabled },
      });
      applyPayload(payload);
      toast.success(t.settings.aiUpdatedToast);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(item: PublicAIModelEndpoint) {
    setBusyId(item.id);
    try {
      const payload = await apiFetch<ApiModelsPayload>(
        `/api/ai/models?id=${encodeURIComponent(item.id)}`,
        { method: "DELETE" },
      );
      applyPayload(payload);
      toast.success(t.settings.aiDeletedToast);
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setBusyId(null);
    }
  }

  async function handleTestExisting(item: PublicAIModelEndpoint) {
    setTestingId(item.id);
    try {
      const res = await apiFetch<TestStatus & { model: string }>("/api/ai/models/test", {
        method: "POST",
        json: { id: item.id },
      });
      setTestResults((prev) => ({ ...prev, [item.id]: res }));
      if (res.ok) {
        toast.success(fmt(t.settings.aiTestSuccessToast, { model: res.model, ms: res.latencyMs }));
      } else {
        toast.error(fmt(t.settings.aiTestFailToast, { model: item.model, msg: res.message }));
      }
    } catch (err) {
      toast.error(errorMessage(err, t));
    } finally {
      setTestingId(null);
    }
  }

  const allDisplayed = [...userModels, ...envModels];

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <Cpu className="size-5 text-accent" />
            {t.settings.aiStatusCard}
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {totalActive > 0 && (
              <Badge variant="accent">{fmt(t.settings.aiModelsCount, { n: totalActive })}</Badge>
            )}
            <Badge variant={totalActive > 0 ? "success" : "warning"}>
              {totalActive > 0 ? t.settings.aiConnected : t.settings.aiDemoMode}
            </Badge>
          </div>
        </div>
        <CardDescription>{t.settings.aiEnvHint}</CardDescription>
      </CardHeader>

      <CardContent className="space-y-6">
        {primaryModel && (
          <div className="grid gap-3 text-sm sm:grid-cols-2">
            <div className="rounded-xl border-2 border-border bg-surface-muted/40 p-3">
              <p className="text-xs font-semibold text-muted-foreground">{t.settings.aiProviderHost}</p>
              <p className="mt-0.5 font-mono text-xs text-foreground">{primaryModel.host ?? "—"}</p>
            </div>
            <div className="rounded-xl border-2 border-border bg-surface-muted/40 p-3">
              <p className="text-xs font-semibold text-muted-foreground">{t.settings.aiModel}</p>
              <p className="mt-0.5 truncate font-mono text-xs text-foreground">{primaryModel.model}</p>
            </div>
          </div>
        )}

        {/* Active & Backup Priority Chain */}
        <div className="space-y-3">
          <div>
            <h3 className="text-sm font-extrabold text-foreground">{t.settings.aiPriorityTitle}</h3>
            <p className="text-xs text-muted-foreground">{t.settings.aiPriorityDesc}</p>
          </div>

          {allDisplayed.length === 0 ? (
            <div className="rounded-xl border-2 border-dashed border-border bg-surface-muted/30 p-4 text-xs text-muted-foreground">
              {t.settings.aiNoModels}
            </div>
          ) : (
            <div className="space-y-2.5">
              {allDisplayed.map((item) => {
                const rank = priorityMap.get(item.id);
                const isUser = item.source === "user";
                const userIdx = isUser ? userModels.findIndex((m) => m.id === item.id) : -1;
                const result = testResults[item.id];
                const isBusy = busyId === item.id;
                const isTesting = testingId === item.id;

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-3 rounded-2xl border-2 p-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      item.enabled
                        ? "border-border bg-surface-muted/30"
                        : "border-border/60 bg-surface-muted/15 opacity-70"
                    }`}
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rank !== undefined ? (
                          <Badge variant={rank === 1 ? "success" : "accent"}>
                            {fmt(t.settings.aiBadgePrimary, { n: rank })}
                          </Badge>
                        ) : (
                          <Badge variant="neutral">{t.settings.aiBadgeDisabled}</Badge>
                        )}
                        <Badge variant="neutral">
                          {isUser ? t.settings.aiBadgeUser : t.settings.aiBadgeEnv}
                        </Badge>
                        <span className="truncate text-sm font-extrabold text-foreground">
                          {item.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span className="truncate font-mono text-foreground/90">{item.model}</span>
                        {item.host && <span>· {item.host}</span>}
                        <span className="inline-flex items-center gap-1">
                          <KeyRound className="size-3" />
                          {item.inheritsEnvKey
                            ? t.settings.aiKeyEnvInherited
                            : item.hasApiKey
                              ? item.maskedApiKey ?? t.settings.aiKeySaved
                              : t.settings.aiKeyNone}
                        </span>
                      </div>

                      {result && (
                        <div
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                            result.ok ? "text-success" : "text-danger"
                          }`}
                        >
                          {result.ok ? (
                            <CheckCircle2 className="size-3.5 shrink-0" />
                          ) : (
                            <XCircle className="size-3.5 shrink-0" />
                          )}
                          <span>
                            {result.ok
                              ? `${result.latencyMs} ms · OK`
                              : `${result.status ?? ""} ${result.message}`.trim()}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {isUser && (
                        <>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="secondary"
                            aria-label={t.settings.aiMoveUp}
                            title={t.settings.aiMoveUp}
                            disabled={isBusy || userIdx <= 0}
                            onClick={() => handleMove(userIdx, -1)}
                          >
                            <ArrowUp />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant="secondary"
                            aria-label={t.settings.aiMoveDown}
                            title={t.settings.aiMoveDown}
                            disabled={isBusy || userIdx === -1 || userIdx >= userModels.length - 1}
                            onClick={() => handleMove(userIdx, 1)}
                          >
                            <ArrowDown />
                          </Button>
                          <Button
                            type="button"
                            size="icon-sm"
                            variant={item.enabled ? "secondary" : "primary"}
                            aria-label={item.enabled ? t.settings.aiDisable : t.settings.aiEnable}
                            title={item.enabled ? t.settings.aiDisable : t.settings.aiEnable}
                            disabled={isBusy}
                            onClick={() => handleToggleEnabled(item)}
                          >
                            <Power />
                          </Button>
                        </>
                      )}

                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={isTesting}
                        disabled={isBusy}
                        onClick={() => handleTestExisting(item)}
                      >
                        <Activity /> {t.settings.aiTestBtn}
                      </Button>

                      {isUser && (
                        <Button
                          type="button"
                          size="icon-sm"
                          variant="danger"
                          aria-label={t.settings.aiDeleteBtn}
                          title={t.settings.aiDeleteBtn}
                          disabled={isBusy}
                          onClick={() => handleDelete(item)}
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Add Model Form */}
        <form
          onSubmit={handleAddModel}
          className="space-y-4 rounded-2xl border-2 border-border bg-surface-muted/25 p-4"
        >
          <div>
            <h3 className="text-sm font-extrabold text-foreground">{t.settings.aiAddTitle}</h3>
            <p className="text-xs text-muted-foreground">{t.settings.aiAddDesc}</p>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-bold text-muted-foreground">{t.settings.aiPresetLabel}</p>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`cursor-pointer rounded-xl border-2 px-2.5 py-1 text-xs font-bold transition-colors ${
                    baseUrl === preset.baseUrl
                      ? "border-accent bg-accent-soft text-accent"
                      : "border-border bg-surface text-foreground hover:border-border-strong"
                  }`}
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-bold text-foreground">
              <span>{t.settings.aiLabelField}</span>
              <Input
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder={t.settings.aiLabelPlaceholder}
                maxLength={60}
              />
            </label>
            <label className="space-y-1 text-xs font-bold text-foreground">
              <span>{t.settings.aiModelField} *</span>
              <Input
                required
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder={modelPlaceholder}
                maxLength={120}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs font-bold text-foreground">
              <span>{t.settings.aiBaseUrlField} *</span>
              <Input
                required
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://openrouter.ai/api/v1"
                maxLength={300}
              />
            </label>
            <label className="space-y-1 text-xs font-bold text-foreground">
              <span>{t.settings.aiApiKeyField}</span>
              <Input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder={t.settings.aiApiKeyPlaceholder}
                maxLength={300}
              />
            </label>
          </div>

          {draftTest && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold ${
                draftTest.ok
                  ? "border-success/30 bg-success-soft text-success"
                  : "border-danger/30 bg-danger-soft text-danger"
              }`}
            >
              {draftTest.ok ? <CheckCircle2 className="size-4 shrink-0" /> : <XCircle className="size-4 shrink-0" />}
              <span>
                {draftTest.ok
                  ? `${draftTest.latencyMs} ms · ${draftTest.message}`
                  : `${draftTest.status ?? ""} ${draftTest.message}`.trim()}
              </span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              loading={testingDraft}
              disabled={!baseUrl.trim() || !model.trim()}
              onClick={handleTestDraft}
            >
              <Activity /> {t.settings.aiTestDraftBtn}
            </Button>
            <Button
              type="submit"
              variant="accent"
              loading={submitting}
              disabled={!baseUrl.trim() || !model.trim()}
            >
              <Plus /> {t.settings.aiAddBtn}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
