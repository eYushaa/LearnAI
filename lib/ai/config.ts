import "server-only";

/**
 * OpenAI-compatible provider configuration. Every value comes from the
 * environment so the provider/model can be swapped without code changes:
 *
 *   AI_BASE_URL     e.g. https://api.openai.com/v1, https://openrouter.ai/api/v1,
 *                   http://localhost:11434/v1 (Ollama), https://api.groq.com/openai/v1
 *   AI_API_KEY      provider API key (optional for local providers)
 *   AI_MODEL        model identifier understood by the provider
 *   AI_TEMPERATURE  default sampling temperature (0..2)
 *   AI_MAX_TOKENS   default completion token budget
 */
export interface AIConfig {
  baseUrl: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  /** Whether to request `response_format: { type: "json_object" }`. */
  jsonMode: boolean;
}

function num(value: string | undefined, fallback: number, min: number, max: number): number {
  const n = value === undefined || value === "" ? NaN : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function getAIConfig(): AIConfig {
  return {
    baseUrl: (process.env.AI_BASE_URL ?? "").trim().replace(/\/+$/, ""),
    apiKey: (process.env.AI_API_KEY ?? "").trim(),
    model: (process.env.AI_MODEL ?? "").trim(),
    temperature: num(process.env.AI_TEMPERATURE, 0.7, 0, 2),
    maxTokens: Math.round(num(process.env.AI_MAX_TOKENS, 4096, 256, 32768)),
    timeoutMs: Math.round(num(process.env.AI_TIMEOUT_MS, 60000, 5000, 180000)),
    maxRetries: Math.round(num(process.env.AI_MAX_RETRIES, 2, 0, 5)),
    jsonMode: (process.env.AI_JSON_MODE ?? "true").toLowerCase() !== "false",
  };
}

/**
 * AI is considered configured when a base URL and model are present. The API
 * key is optional to support local OpenAI-compatible servers (Ollama, LM Studio).
 */
export function isAIConfigured(): boolean {
  const c = getAIConfig();
  return Boolean(c.baseUrl && c.model);
}

/** Non-secret description of the active provider, safe to show in the UI. */
export function describeAIProvider(): { configured: boolean; host: string | null; model: string | null } {
  const c = getAIConfig();
  if (!c.baseUrl || !c.model) return { configured: false, host: null, model: null };
  let host: string | null = null;
  try {
    host = new URL(c.baseUrl).host;
  } catch {
    host = null;
  }
  return { configured: true, host, model: c.model };
}
