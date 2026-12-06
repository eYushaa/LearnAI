import "server-only";
import type { ZodType, z } from "zod";
import { getAIConfig, getAllModelEndpoints, type AIConfig } from "./config";
import { AIError, type AIErrorKind } from "./errors";
import { extractJson } from "./json";
import { endpointKey, orderEndpointsByCooldown, type AIModelEndpoint } from "./models-pure";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatOptions {
  messages: ChatMessage[];
  temperature?: number;
  maxTokens?: number;
  /** Ask for a JSON object response (falls back automatically if unsupported). */
  json?: boolean;
  /** Short operation label for logs (never includes content). */
  operation: string;
  /** Optional set of endpointKey strings to skip (e.g. after schema mismatch). */
  excludeKeys?: Set<string>;
  /** Total time budget across all attempts/failovers (default 48000ms). */
  totalBudgetMs?: number;
}

export interface ChatResult {
  content: string;
  model: string;
  endpointKey?: string;
  providerHost?: string | null;
  usedFallback?: boolean;
  usage?: { promptTokens?: number; completionTokens?: number };
}

export interface ModelTestResult {
  ok: boolean;
  latencyMs: number;
  model: string;
  status?: number;
  errorKind?: AIErrorKind;
  message: string;
}

const runtimeState = globalThis as unknown as {
  __lpJsonModeUnsupportedMap?: Map<string, boolean>;
  __lpAiCooldowns?: Map<string, number>;
};

function getJsonModeMap(): Map<string, boolean> {
  if (!runtimeState.__lpJsonModeUnsupportedMap) {
    runtimeState.__lpJsonModeUnsupportedMap = new Map();
  }
  return runtimeState.__lpJsonModeUnsupportedMap;
}

function getCooldownMap(): Map<string, number> {
  if (!runtimeState.__lpAiCooldowns) {
    runtimeState.__lpAiCooldowns = new Map();
  }
  return runtimeState.__lpAiCooldowns;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function backoff(attempt: number, retryAfterHeader: string | null): number {
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 20000);
  const base = 600 * 2 ** attempt;
  return Math.min(base + Math.random() * 300, 10000);
}

function computeCooldownMs(err: AIError): number {
  const retryAfterRaw = (err as AIError & { retryAfter?: string | null }).retryAfter;
  const retryAfter = retryAfterRaw ? Number(retryAfterRaw) : NaN;
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return Math.min(retryAfter * 1000, 90000);
  }
  if (err.kind === "rate_limited") return 45000;
  if (err.kind === "timeout" || err.kind === "network" || (err.status && err.status >= 500)) return 30000;
  return 0;
}

function hostOf(baseUrl: string): string | null {
  try {
    return new URL(baseUrl).host;
  } catch {
    return null;
  }
}

async function extractUpstreamErrorDetail(res: Response): Promise<string> {
  try {
    const raw = (await res.text()).slice(0, 2000);
    if (!raw) return "";
    let detail = raw;
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const nestedErr = parsed?.error as Record<string, unknown> | undefined;
      const msg =
        (typeof nestedErr?.message === "string" && nestedErr.message) ||
        (typeof parsed?.message === "string" && parsed.message) ||
        (typeof parsed?.detail === "string" && parsed.detail) ||
        "";
      if (msg) detail = msg;
    } catch {
      // Plain text error body.
    }
    return detail
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, "Bearer [redacted]")
      .replace(/\bsk-[A-Za-z0-9_-]{8,}\b/g, "sk-[redacted]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 140);
  } catch {
    return "";
  }
}

/**
 * Calls `POST {ep.baseUrl}/chat/completions` across the prioritized endpoint chain
 * with automatic failover & cooldown whenever an endpoint is busy (429),
 * overloaded (5xx), timed out, unreachable, or rejects JSON mode.
 */
export async function chatCompletion(opts: ChatOptions): Promise<ChatResult> {
  const { activeChain } = await getAllModelEndpoints();
  const candidates = opts.excludeKeys
    ? activeChain.filter((ep) => !opts.excludeKeys!.has(endpointKey(ep)))
    : activeChain;

  if (candidates.length === 0) {
    throw new AIError("not_configured", "AI provider is not configured");
  }

  const cfg = getAIConfig();
  const jsonUnsupported = getJsonModeMap();
  const cooldowns = getCooldownMap();
  const ordered = orderEndpointsByCooldown(candidates, cooldowns);

  const isMulti = ordered.length > 1;
  const attemptsPerModel = isMulti ? 1 : cfg.maxRetries + 1;

  let lastError: AIError | null = null;
  const failures: string[] = [];
  const started = Date.now();
  const deadline = started + Math.max(5000, opts.totalBudgetMs ?? 54000);

  for (let idx = 0; idx < ordered.length; idx++) {
    const remainingMs = deadline - Date.now();
    if (remainingMs < 3500) break;

    const perModelTimeout = isMulti ? Math.min(cfg.timeoutMs, idx === 0 ? 45000 : 25000) : cfg.timeoutMs;
    const ep = ordered[idx]!;
    const key = endpointKey(ep);
    let useJsonMode = Boolean(opts.json && cfg.jsonMode && !jsonUnsupported.get(key));

    for (let attempt = 0; attempt < attemptsPerModel; attempt++) {
      const attemptRemaining = deadline - Date.now();
      if (attemptRemaining < 3500) break;
      const effectiveTimeout = Math.max(3000, Math.min(perModelTimeout, attemptRemaining - 1000));

      try {
        const result = await requestOnce(ep, cfg, opts, useJsonMode, effectiveTimeout);
        cooldowns.delete(key);
        if (process.env.AI_DEBUG === "true") {
          console.info(
            `[ai] op=${opts.operation} model=${ep.model} ok attempt=${attempt} fallback=${idx > 0} ms=${Date.now() - started}`,
          );
        }
        return {
          ...result,
          endpointKey: key,
          providerHost: hostOf(ep.baseUrl),
          usedFallback: idx > 0,
        };
      } catch (err) {
        const e =
          err instanceof AIError ? err : new AIError("network", "Unknown AI client failure", undefined, true);
        // Provider does not support response_format → retry this same endpoint immediately without it.
        if (useJsonMode && e.kind === "upstream" && (e.status === 400 || e.status === 422)) {
          jsonUnsupported.set(key, true);
          useJsonMode = false;
          attempt--;
          continue;
        }
        lastError = e;
        console.warn(
          `[ai] op=${opts.operation} model=${ep.model} failed kind=${e.kind} status=${e.status ?? "-"} attempt=${attempt} failover=${idx + 1 < ordered.length} detail=${e.message}`,
        );
        if (!e.retryable || attempt === attemptsPerModel - 1) {
          const cd = computeCooldownMs(e);
          if (cd > 0) cooldowns.set(key, Date.now() + cd);
          if (failures.length < 4) {
            failures.push(`${ep.model}: ${e.status ? `HTTP ${e.status} ` : ""}${e.message}`.trim());
          }
          break;
        }
        await sleep(backoff(attempt, (e as AIError & { retryAfter?: string | null }).retryAfter ?? null));
      }
    }
  }

  if (lastError) {
    const summary = failures.join(" | ").slice(0, 360);
    throw new AIError(lastError.kind, summary || lastError.message, lastError.status, lastError.retryable);
  }
  throw new AIError("upstream", "AI request failed");
}

async function requestOnce(
  ep: AIModelEndpoint,
  cfg: AIConfig,
  opts: ChatOptions,
  jsonMode: boolean,
  timeoutMs: number,
): Promise<ChatResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const body: Record<string, unknown> = {
    model: ep.model,
    messages: opts.messages,
    temperature: opts.temperature ?? cfg.temperature,
    max_tokens: opts.maxTokens ?? cfg.maxTokens,
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  let res: Response;
  try {
    res = await fetch(`${ep.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(ep.apiKey ? { Authorization: `Bearer ${ep.apiKey}` } : {}),
        "X-Title": "LinguaPath",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw new AIError("timeout", "Request timed out", undefined, true);
    throw new AIError("network", "Network error contacting provider", undefined, true);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    const detail = await extractUpstreamErrorDetail(res);
    if (res.status === 429) {
      const e = new AIError("rate_limited", detail || "HTTP 429 rate limited", 429, true) as AIError & {
        retryAfter?: string | null;
      };
      e.retryAfter = res.headers.get("retry-after");
      throw e;
    }
    if (res.status === 401 || res.status === 403) {
      throw new AIError("upstream", detail || `HTTP ${res.status} unauthorized`, res.status, false);
    }
    throw new AIError("upstream", detail || `HTTP ${res.status}`, res.status, res.status >= 500 || res.status === 408);
  }

  let payload: {
    model?: string;
    choices?: {
      message?: { content?: string | null; reasoning_content?: string | null; reasoning?: string | null };
      finish_reason?: string;
    }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    payload = await res.json();
  } catch {
    throw new AIError("invalid_response", "Provider returned non-JSON payload", res.status, true);
  }
  const msg = payload.choices?.[0]?.message;
  const rawContent = msg?.content;
  const allowReasoningFallback = Boolean(opts.json || opts.operation === "settings.test");
  const fallbackReasoning =
    allowReasoningFallback && (!rawContent || !rawContent.trim())
      ? msg?.reasoning_content || msg?.reasoning || null
      : null;
  const content = typeof rawContent === "string" && rawContent.trim() ? rawContent : fallbackReasoning;

  if (typeof content !== "string" || content.trim() === "") {
    const finish = payload.choices?.[0]?.finish_reason;
    throw new AIError(
      "invalid_response",
      `Empty completion${finish ? ` (finish_reason=${finish})` : ""}`,
      res.status,
      true,
    );
  }
  return {
    content,
    model: payload.model ?? ep.model,
    usage: { promptTokens: payload.usage?.prompt_tokens, completionTokens: payload.usage?.completion_tokens },
  };
}

/**
 * Requests a JSON response and validates it against a Zod schema.
 * Performs one controlled "repair" round on validation failure, and if a model
 * still produces invalid JSON/schema while backup models exist, fails over to
 * the next active model cleanly.
 */
export async function generateStructured<S extends ZodType>(
  opts: Omit<ChatOptions, "json"> & { schema: S; repairAttempts?: number },
): Promise<{ data: z.infer<S>; model: string }> {
  const repairAttempts = opts.repairAttempts ?? 1;
  const { activeChain } = await getAllModelEndpoints();
  const maxModelTries = Math.max(1, Math.min(3, activeChain.length));
  const failedSchemaKeys = new Set<string>(opts.excludeKeys ?? []);
  const schemaFailures: string[] = [];
  const overallDeadline = Date.now() + Math.max(5000, opts.totalBudgetMs ?? 54000);

  for (let modelTry = 0; modelTry < maxModelTries; modelTry++) {
    if (overallDeadline - Date.now() < 4000) break;
    const messages = [...opts.messages];
    let lastEndpointKey: string | undefined;
    let lastModelName: string | undefined;
    let lastFirstProblem = "schema mismatch";

    for (let round = 0; round <= repairAttempts; round++) {
      const remainingBudget = overallDeadline - Date.now();
      if (remainingBudget < 3500) break;
      let result: ChatResult;
      try {
        result = await chatCompletion({
          ...opts,
          messages,
          json: true,
          excludeKeys: failedSchemaKeys,
          totalBudgetMs: remainingBudget,
        });
      } catch (err) {
        if (err instanceof AIError && schemaFailures.length > 0) {
          const combined = [...schemaFailures, err.message].join(" | ").slice(0, 360);
          throw new AIError(err.kind, combined, err.status, err.retryable);
        }
        throw err;
      }
      lastEndpointKey = result.endpointKey;
      lastModelName = result.model;

      let parsed: unknown;
      let problem: string;
      try {
        parsed = extractJson(result.content);
        const validation = opts.schema.safeParse(parsed);
        if (validation.success) return { data: validation.data, model: result.model };
        const issues = validation.error.issues;
        lastFirstProblem = issues[0] ? `${issues[0].path.join(".") || "root"}: ${issues[0].message}` : "schema mismatch";
        problem = issues
          .slice(0, 12)
          .map((i) => `- ${i.path.join(".") || "(root)"}: ${i.message}`)
          .join("\n");
      } catch {
        lastFirstProblem = "invalid JSON";
        problem = "- The response was not valid JSON.";
      }
      console.warn(`[ai] op=${opts.operation} model=${result.model} schema_mismatch round=${round}`);
      if (round < repairAttempts) {
        messages.push(
          { role: "assistant", content: result.content.slice(0, 6000) },
          {
            role: "user",
            content: `Your previous response did not match the required JSON schema. Problems:\n${problem}\n\nReturn ONLY the corrected JSON object, with no commentary and no markdown fences.`,
          },
        );
      }
    }

    if (lastModelName) {
      schemaFailures.push(`${lastModelName}: ${lastFirstProblem.slice(0, 70)}`);
    }
    if (lastEndpointKey && modelTry + 1 < maxModelTries) {
      failedSchemaKeys.add(lastEndpointKey);
      continue;
    }
    break;
  }

  throw new AIError(
    "invalid_response",
    schemaFailures.join(" | ").slice(0, 360) || "AI response failed schema validation",
  );
}

/** Sends a minimal health-check prompt to verify a specific model endpoint. */
export async function testModelEndpoint(ep: AIModelEndpoint): Promise<ModelTestResult> {
  const started = Date.now();
  const cfg = getAIConfig();
  try {
    const res = await requestOnce(
      ep,
      cfg,
      {
        operation: "settings.test",
        messages: [{ role: "user", content: "Reply with OK." }],
        maxTokens: 256,
        temperature: 0,
      },
      false,
      12000,
    );
    return {
      ok: true,
      latencyMs: Date.now() - started,
      model: res.model,
      status: 200,
      message: "Connected successfully.",
    };
  } catch (err) {
    const e = err instanceof AIError ? err : new AIError("network", "Could not reach endpoint");
    return {
      ok: false,
      latencyMs: Date.now() - started,
      model: ep.model,
      status: e.status,
      errorKind: e.kind,
      message: e.message,
    };
  }
}
