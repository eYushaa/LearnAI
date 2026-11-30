import "server-only";
import { cookies } from "next/headers";
import {
  decryptUserModels,
  endpointKey,
  parseEnvModelEndpoints,
  toPublicEndpoint,
  validateEndpointBaseUrl,
  type AIModelEndpoint,
  type PublicAIModelEndpoint,
  type StoredUserModel,
} from "./models-pure";

export type { AIModelEndpoint, PublicAIModelEndpoint, StoredUserModel };

export const AI_MODELS_COOKIE = "lp_ai_models";
export const MAX_USER_MODELS = 8;

/**
 * Global OpenAI-compatible tuning defaults read from the server environment.
 * Multi-model/multi-provider endpoints come from both user settings (encrypted
 * cookie) and environment variables (AI_BASE_URL / AI_FALLBACK_MODELS /
 * AI_PROVIDER_2..5_* / AI_PROVIDERS_JSON).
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

export function getAiConfigSecret(): string {
  return (
    process.env.AI_CONFIG_SECRET?.trim() ||
    process.env.DEMO_SESSION_SECRET?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    "linguapath-ai-config-secret-v1"
  );
}

export function getEnvModelEndpoints(): AIModelEndpoint[] {
  return parseEnvModelEndpoints(process.env);
}

export async function getStoredUserModels(): Promise<StoredUserModel[]> {
  try {
    const cookieStore = await cookies();
    const raw = cookieStore.get(AI_MODELS_COOKIE)?.value;
    return decryptUserModels(raw, getAiConfigSecret());
  } catch {
    return [];
  }
}

export function resolveEnvKeyForHost(host: string, envModels: AIModelEndpoint[]): string {
  for (const envEp of envModels) {
    if (!envEp.apiKey) continue;
    const check = validateEndpointBaseUrl(envEp.baseUrl);
    if (check.ok && check.host === host) {
      return envEp.apiKey;
    }
  }
  return "";
}

export function hydrateUserEndpoints(
  stored: StoredUserModel[],
  envModels: AIModelEndpoint[],
): AIModelEndpoint[] {
  return stored.map((item) => {
    let resolvedKey = item.apiKey.trim();
    if (!resolvedKey) {
      const check = validateEndpointBaseUrl(item.baseUrl);
      if (check.ok) {
        resolvedKey = resolveEnvKeyForHost(check.host, envModels);
      }
    }
    return {
      id: item.id,
      label: item.label,
      baseUrl: item.baseUrl,
      apiKey: resolvedKey,
      model: item.model,
      enabled: item.enabled,
      source: "user",
    };
  });
}

export function buildPublicModelViews(stored: StoredUserModel[], envModels: AIModelEndpoint[]): {
  userModels: PublicAIModelEndpoint[];
  envModels: PublicAIModelEndpoint[];
  activeChain: PublicAIModelEndpoint[];
} {
  const pubUser = stored.map((item) => {
    const check = validateEndpointBaseUrl(item.baseUrl);
    const inheritsEnv = !item.apiKey.trim() && check.ok && Boolean(resolveEnvKeyForHost(check.host, envModels));
    return toPublicEndpoint(
      {
        id: item.id,
        label: item.label,
        baseUrl: item.baseUrl,
        apiKey: item.apiKey,
        model: item.model,
        enabled: item.enabled,
        source: "user",
      },
      inheritsEnv,
    );
  });

  const pubEnv = envModels.map((ep) => toPublicEndpoint(ep, false));

  const seen = new Set<string>();
  const activeChain: PublicAIModelEndpoint[] = [];
  for (const item of [...pubUser.filter((m) => m.enabled), ...pubEnv]) {
    const key = endpointKey(item);
    if (seen.has(key)) continue;
    seen.add(key);
    activeChain.push(item);
  }

  return { userModels: pubUser, envModels: pubEnv, activeChain };
}

export async function getUserModelEndpoints(): Promise<AIModelEndpoint[]> {
  const [stored, envModels] = await Promise.all([getStoredUserModels(), Promise.resolve(getEnvModelEndpoints())]);
  return hydrateUserEndpoints(stored, envModels);
}

export async function getAllModelEndpoints(): Promise<{
  storedUserModels: StoredUserModel[];
  userModels: AIModelEndpoint[];
  envModels: AIModelEndpoint[];
  activeChain: AIModelEndpoint[];
}> {
  const envModels = getEnvModelEndpoints();
  const storedUserModels = await getStoredUserModels();
  const userModels = hydrateUserEndpoints(storedUserModels, envModels);

  const seen = new Set<string>();
  const activeChain: AIModelEndpoint[] = [];
  for (const ep of [...userModels.filter((m) => m.enabled), ...envModels]) {
    const key = endpointKey(ep);
    if (seen.has(key)) continue;
    seen.add(key);
    activeChain.push(ep);
  }

  return { storedUserModels, userModels, envModels, activeChain };
}

/**
 * AI is considered configured when at least one enabled user model or server
 * env model is available in the failover chain.
 */
export async function isAIConfigured(): Promise<boolean> {
  const { activeChain } = await getAllModelEndpoints();
  return activeChain.length > 0;
}

/** Non-secret description of the active provider chain, safe to show in the UI. */
export async function describeAIProvider(): Promise<{
  configured: boolean;
  host: string | null;
  model: string | null;
  totalModels: number;
  models: PublicAIModelEndpoint[];
}> {
  const { storedUserModels, envModels } = await getAllModelEndpoints();
  const { activeChain } = buildPublicModelViews(storedUserModels, envModels);
  const primary = activeChain[0] ?? null;

  if (!primary) {
    return { configured: false, host: null, model: null, totalModels: 0, models: [] };
  }

  return {
    configured: true,
    host: primary.host,
    model: primary.model,
    totalModels: activeChain.length,
    models: activeChain,
  };
}
