import "server-only";
import type { ZodType, z } from "zod";
import { getAIConfig, isAIConfigured, type AIConfig } from "./config";
import { AIError } from "./errors";
import { extractJson } from "./json";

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
}

export interface ChatResult {
  content: string;
  model: string;
  usage?: { promptTokens?: number; completionTokens?: number };
}

// Remember per-process when the provider rejects response_format so we stop sending it.
const runtimeFlags = globalThis as unknown as { __lpJsonModeUnsupported?: boolean };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function backoff(attempt: number, retryAfterHeader: string | null): number {
  const retryAfter = retryAfterHeader ? Number(retryAfterHeader) : NaN;
  if (Number.isFinite(retryAfter) && retryAfter > 0) return Math.min(retryAfter * 1000, 20000);
  const base = 600 * 2 ** attempt;
  return Math.min(base + Math.random() * 300, 10000);
}

/**
 * Calls `POST {AI_BASE_URL}/chat/completions` on any OpenAI-compatible
 * provider, with timeout, retry (429 / 5xx / network) and exponential backoff.
 */
export async function chatCompletion(opts: ChatOptions): Promise<ChatResult> {
  if (!isAIConfigured()) throw new AIError("not_configured", "AI provider is not configured");
  const cfg = getAIConfig();
  let useJsonMode = Boolean(opts.json && cfg.jsonMode && !runtimeFlags.__lpJsonModeUnsupported);
  let lastError: AIError | null = null;
  const started = Date.now();

  for (let attempt = 0; attempt <= cfg.maxRetries; attempt++) {
    try {
      const result = await requestOnce(cfg, opts, useJsonMode);
      if (process.env.AI_DEBUG === "true") {
        console.info(`[ai] op=${opts.operation} ok attempt=${attempt} ms=${Date.now() - started}`);
      }
      return result;
    } catch (err) {
      const e = err instanceof AIError ? err : new AIError("network", "Unknown AI client failure", undefined, true);
      // Provider does not support response_format → retry immediately without it.
      if (useJsonMode && e.kind === "upstream" && e.status === 400) {
        runtimeFlags.__lpJsonModeUnsupported = true;
        useJsonMode = false;
        attempt--;
        continue;
      }
      lastError = e;
      console.warn(`[ai] op=${opts.operation} failed kind=${e.kind} status=${e.status ?? "-"} attempt=${attempt}`);
      if (!e.retryable || attempt === cfg.maxRetries) break;
      await sleep(backoff(attempt, (e as AIError & { retryAfter?: string | null }).retryAfter ?? null));
    }
  }
  throw lastError ?? new AIError("upstream", "AI request failed");
}

async function requestOnce(cfg: AIConfig, opts: ChatOptions, jsonMode: boolean): Promise<ChatResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.timeoutMs);
  const body: Record<string, unknown> = {
    model: cfg.model,
    messages: opts.messages,
    temperature: opts.temperature ?? cfg.temperature,
    max_tokens: opts.maxTokens ?? cfg.maxTokens,
  };
  if (jsonMode) body.response_format = { type: "json_object" };

  let res: Response;
  try {
    res = await fetch(`${cfg.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey}` } : {}),
        // Optional attribution headers used by some aggregators (e.g. OpenRouter); harmless elsewhere.
        "X-Title": "LinguaPath",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
      cache: "no-store",
    });
  } catch (err) {
    if ((err as Error).name === "AbortError") throw new AIError("timeout", "AI request timed out", undefined, true);
    throw new AIError("network", "Network error contacting AI provider", undefined, true);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    // Drain body without logging it (may echo user content).
    await res.text().catch(() => "");
    if (res.status === 429) {
      const e = new AIError("rate_limited", "AI provider rate limit", 429, true) as AIError & { retryAfter?: string | null };
      e.retryAfter = res.headers.get("retry-after");
      throw e;
    }
    if (res.status === 401 || res.status === 403) throw new AIError("upstream", "AI provider rejected credentials", res.status, false);
    throw new AIError("upstream", "AI provider error", res.status, res.status >= 500 || res.status === 408);
  }

  let payload: {
    model?: string;
    choices?: { message?: { content?: string | null }; finish_reason?: string }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
  };
  try {
    payload = await res.json();
  } catch {
    throw new AIError("invalid_response", "AI provider returned non-JSON payload", res.status, true);
  }
  const content = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.trim() === "") {
    throw new AIError("invalid_response", "AI provider returned an empty completion", res.status, true);
  }
  return {
    content,
    model: payload.model ?? cfg.model,
    usage: { promptTokens: payload.usage?.prompt_tokens, completionTokens: payload.usage?.completion_tokens },
  };
}

/**
 * Requests a JSON response and validates it against a Zod schema.
 * On parse/validation failure it performs one controlled "repair" round,
 * sending the validation issues back to the model.
 */
export async function generateStructured<S extends ZodType>(
  opts: Omit<ChatOptions, "json"> & { schema: S; repairAttempts?: number },
): Promise<{ data: z.infer<S>; model: string }> {
  const repairAttempts = opts.repairAttempts ?? 1;
  const messages = [...opts.messages];

  for (let round = 0; round <= repairAttempts; round++) {
    const result = await chatCompletion({ ...opts, messages, json: true });
    let parsed: unknown;
    let problem: string;
    try {
      parsed = extractJson(result.content);
      const validation = opts.schema.safeParse(parsed);
      if (validation.success) return { data: validation.data, model: result.model };
      problem = validation.error.issues
        .slice(0, 12)
        .map((i) => `- ${i.path.join(".") || "(root)"}: ${i.message}`)
        .join("\n");
    } catch {
      problem = "- The response was not valid JSON.";
    }
    console.warn(`[ai] op=${opts.operation} schema_mismatch round=${round}`);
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
  throw new AIError("invalid_response", "AI response failed schema validation");
}
