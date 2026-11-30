import crypto from "node:crypto";

export interface AIModelEndpoint {
  id: string;
  label: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  enabled: boolean;
  source: "user" | "env";
}

export interface StoredUserModel {
  id: string;
  label: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  enabled: boolean;
}

export interface PublicAIModelEndpoint {
  id: string;
  label: string;
  baseUrl: string;
  host: string | null;
  model: string;
  enabled: boolean;
  hasApiKey: boolean;
  maskedApiKey: string | null;
  inheritsEnvKey?: boolean;
  source: "user" | "env";
}

export function endpointKey(ep: Pick<AIModelEndpoint, "baseUrl" | "model">): string {
  return `${ep.baseUrl.trim().replace(/\/+$/, "").toLowerCase()}|${ep.model.trim()}`;
}

/** Validates an OpenAI-compatible base URL and blocks SSRF metadata/link-local hosts. */
export function validateEndpointBaseUrl(
  rawUrl: string,
): { ok: true; url: string; host: string } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) return { ok: false, error: "Base URL is required." };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, error: "Invalid Base URL format." };
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return { ok: false, error: "Base URL must start with https:// or http://." };
  }

  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !host ||
    host.startsWith("169.254.") ||
    host === "metadata.google.internal" ||
    host === "metadata.goog" ||
    host === "100.100.100.200" ||
    host.startsWith("fe80:") ||
    host.startsWith("fd00:")
  ) {
    return { ok: false, error: "Base URL host is not allowed." };
  }

  const normalizedPath = parsed.pathname.replace(/\/chat\/completions\/?$/i, "").replace(/\/+$/, "");
  const cleanUrl = `${parsed.origin}${normalizedPath}`;
  return { ok: true, url: cleanUrl, host: parsed.host };
}

export function maskApiKey(key: string): string | null {
  const clean = key.trim();
  if (!clean) return null;
  if (clean.length <= 8) return "••••";
  return `${clean.slice(0, 4)}…${clean.slice(-4)}`;
}

export function toPublicEndpoint(ep: AIModelEndpoint, inheritsEnvKey = false): PublicAIModelEndpoint {
  let host: string | null = null;
  try {
    host = new URL(ep.baseUrl).host;
  } catch {
    host = null;
  }
  const hasOwnKey = Boolean(ep.apiKey.trim());
  return {
    id: ep.id,
    label: ep.label,
    baseUrl: ep.baseUrl,
    host,
    model: ep.model,
    enabled: ep.enabled,
    hasApiKey: hasOwnKey || inheritsEnvKey,
    maskedApiKey: maskApiKey(ep.apiKey),
    inheritsEnvKey: !hasOwnKey && inheritsEnvKey,
    source: ep.source,
  };
}

/**
 * Parses configured AI endpoints from environment variables:
 *   1. AI_BASE_URL + AI_API_KEY + AI_MODEL (comma-separated supported)
 *   2. AI_FALLBACK_MODELS (comma-separated models on primary AI_BASE_URL)
 *   3. AI_PROVIDER_2_* .. AI_PROVIDER_5_* (BASE_URL, API_KEY, MODEL, LABEL)
 *   4. AI_PROVIDERS_JSON (JSON array of { label?, baseUrl, apiKey?, model })
 */
export function parseEnvModelEndpoints(envObj: Record<string, string | undefined>): AIModelEndpoint[] {
  const result: AIModelEndpoint[] = [];
  const seen = new Set<string>();

  const pushEndpoint = (rawBaseUrl: string | undefined, rawApiKey: string | undefined, rawModel: string | undefined, rawLabel?: string) => {
    const model = (rawModel ?? "").trim();
    if (!model) return;
    const valid = validateEndpointBaseUrl(rawBaseUrl ?? "");
    if (!valid.ok) return;

    const ep: AIModelEndpoint = {
      id: `env-${result.length + 1}`,
      label: (rawLabel ?? "").trim() || `${valid.host} · ${model}`,
      baseUrl: valid.url,
      apiKey: (rawApiKey ?? "").trim(),
      model,
      enabled: true,
      source: "env",
    };
    const key = endpointKey(ep);
    if (seen.has(key)) return;
    seen.add(key);
    result.push(ep);
  };

  const primaryBase = (envObj.AI_BASE_URL ?? "").trim();
  const primaryKey = (envObj.AI_API_KEY ?? "").trim();

  for (const m of (envObj.AI_MODEL ?? "").split(",")) {
    pushEndpoint(primaryBase, primaryKey, m);
  }
  for (const m of (envObj.AI_FALLBACK_MODELS ?? "").split(",")) {
    pushEndpoint(primaryBase, primaryKey, m);
  }

  for (let i = 2; i <= 5; i++) {
    const base = (envObj[`AI_PROVIDER_${i}_BASE_URL`] ?? "").trim() || primaryBase;
    const apiKey = envObj[`AI_PROVIDER_${i}_API_KEY`] !== undefined ? envObj[`AI_PROVIDER_${i}_API_KEY`] : primaryKey;
    const label = envObj[`AI_PROVIDER_${i}_LABEL`];
    for (const m of (envObj[`AI_PROVIDER_${i}_MODEL`] ?? "").split(",")) {
      pushEndpoint(base, apiKey, m, label);
    }
  }

  const jsonRaw = (envObj.AI_PROVIDERS_JSON ?? "").trim();
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw);
      if (Array.isArray(parsed)) {
        for (const item of parsed) {
          if (!item || typeof item !== "object") continue;
          const r = item as Record<string, unknown>;
          pushEndpoint(
            typeof r.baseUrl === "string" ? r.baseUrl : primaryBase,
            typeof r.apiKey === "string" ? r.apiKey : primaryKey,
            typeof r.model === "string" ? r.model : "",
            typeof r.label === "string" ? r.label : undefined,
          );
        }
      }
    } catch {
      // Ignore malformed optional JSON env.
    }
  }

  return result;
}

function deriveAesKey(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret, "utf8").digest();
}

export function encryptUserModels(models: StoredUserModel[], secret: string): string {
  const key = deriveAesKey(secret);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const plaintext = Buffer.from(JSON.stringify(models), "utf8");
  const ct = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString("base64url")}.${tag.toString("base64url")}.${ct.toString("base64url")}`;
}

export function decryptUserModels(token: string | undefined, secret: string): StoredUserModel[] {
  if (!token) return [];
  const parts = token.split(".");
  if (parts.length !== 4 || parts[0] !== "v1") return [];
  try {
    const iv = Buffer.from(parts[1]!, "base64url");
    const tag = Buffer.from(parts[2]!, "base64url");
    const ct = Buffer.from(parts[3]!, "base64url");
    if (
      iv.length !== 12 ||
      tag.length !== 16 ||
      iv.toString("base64url") !== parts[1] ||
      tag.toString("base64url") !== parts[2] ||
      ct.toString("base64url") !== parts[3]
    ) {
      return [];
    }
    const decipher = crypto.createDecipheriv("aes-256-gcm", deriveAesKey(secret), iv);
    decipher.setAuthTag(tag);
    const pt = Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
    const parsed: unknown = JSON.parse(pt);
    if (!Array.isArray(parsed)) return [];
    const clean: StoredUserModel[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      if (
        typeof r.id !== "string" ||
        typeof r.baseUrl !== "string" ||
        typeof r.model !== "string" ||
        !r.id.trim() ||
        !r.model.trim()
      ) {
        continue;
      }
      const urlCheck = validateEndpointBaseUrl(r.baseUrl);
      if (!urlCheck.ok) continue;
      clean.push({
        id: r.id.trim(),
        label: typeof r.label === "string" && r.label.trim() ? r.label.trim().slice(0, 60) : `${urlCheck.host} · ${r.model.trim()}`,
        baseUrl: urlCheck.url,
        apiKey: typeof r.apiKey === "string" ? r.apiKey : "",
        model: r.model.trim(),
        enabled: r.enabled !== false,
      });
    }
    return clean;
  } catch {
    return [];
  }
}

/**
 * Orders endpoints so healthy models run first in priority order, while any
 * currently busy/cooled-down models are moved to the back sorted by soonest expiry.
 */
export function orderEndpointsByCooldown(
  endpoints: AIModelEndpoint[],
  cooldowns: Map<string, number>,
  now = Date.now(),
): AIModelEndpoint[] {
  const healthy: AIModelEndpoint[] = [];
  const cooled: { ep: AIModelEndpoint; until: number }[] = [];

  for (const ep of endpoints) {
    const until = cooldowns.get(endpointKey(ep));
    if (until !== undefined && until > now) {
      cooled.push({ ep, until });
    } else {
      healthy.push(ep);
    }
  }

  cooled.sort((a, b) => a.until - b.until);
  return [...healthy, ...cooled.map((c) => c.ep)];
}
