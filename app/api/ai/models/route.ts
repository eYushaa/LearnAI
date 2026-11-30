import crypto from "node:crypto";
import { z } from "zod";
import { ApiError, ok, parseBody, parseQuery, route } from "@/lib/api/http";
import { getDb } from "@/lib/auth/session";
import { isHttpsRequest } from "@/lib/auth/demo-token";
import {
  AI_MODELS_COOKIE,
  MAX_USER_MODELS,
  buildPublicModelViews,
  getAiConfigSecret,
  getEnvModelEndpoints,
  getStoredUserModels,
} from "@/lib/ai/config";
import { encryptUserModels, validateEndpointBaseUrl, type StoredUserModel } from "@/lib/ai/models-pure";

const CreateSchema = z.object({
  label: z.string().trim().max(60).optional(),
  baseUrl: z.string().trim().min(1).max(300),
  model: z.string().trim().min(1).max(120),
  apiKey: z.string().trim().max(300).optional(),
  enabled: z.boolean().optional(),
});

const PatchReorderSchema = z.object({
  order: z.array(z.string().trim().min(1)).min(1).max(MAX_USER_MODELS),
});

const PatchUpdateSchema = z.object({
  id: z.string().trim().min(1),
  label: z.string().trim().max(60).optional(),
  baseUrl: z.string().trim().min(1).max(300).optional(),
  model: z.string().trim().min(1).max(120).optional(),
  apiKey: z.string().trim().max(300).optional(),
  clearApiKey: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

const PatchSchema = z.union([PatchReorderSchema, PatchUpdateSchema]);

const DeleteQuerySchema = z.object({
  id: z.string().trim().min(1),
});

function buildResponsePayload(stored: StoredUserModel[]) {
  const envModels = getEnvModelEndpoints();
  return buildPublicModelViews(stored, envModels);
}

function respondWithCookie(req: Request, stored: StoredUserModel[]) {
  const res = ok(buildResponsePayload(stored));
  const opts = {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isHttpsRequest(req),
  };
  if (stored.length === 0) {
    res.cookies.set(AI_MODELS_COOKIE, "", { ...opts, maxAge: 0 });
  } else {
    res.cookies.set(AI_MODELS_COOKIE, encryptUserModels(stored, getAiConfigSecret()), {
      ...opts,
      maxAge: 60 * 60 * 24 * 90,
    });
  }
  return res;
}

export const GET = route("ai.models.list", async () => {
  await getDb();
  const stored = await getStoredUserModels();
  return ok(buildResponsePayload(stored));
});

export const POST = route("ai.models.add", async (req) => {
  await getDb();
  const input = await parseBody(req, CreateSchema);
  const urlCheck = validateEndpointBaseUrl(input.baseUrl);
  if (!urlCheck.ok) throw new ApiError("VALIDATION_ERROR", urlCheck.error);

  const stored = await getStoredUserModels();
  if (stored.length >= MAX_USER_MODELS) {
    throw new ApiError("VALIDATION_ERROR", `Maximum of ${MAX_USER_MODELS} custom models allowed.`);
  }

  const nextItem: StoredUserModel = {
    id: crypto.randomUUID(),
    label: input.label?.trim() || `${urlCheck.host} · ${input.model}`,
    baseUrl: urlCheck.url,
    apiKey: input.apiKey?.trim() ?? "",
    model: input.model,
    enabled: input.enabled ?? true,
  };

  const next = [...stored, nextItem];
  return respondWithCookie(req, next);
});

export const PATCH = route("ai.models.update", async (req) => {
  await getDb();
  const body = await parseBody(req, PatchSchema);
  const stored = await getStoredUserModels();

  if ("order" in body) {
    const byId = new Map(stored.map((m) => [m.id, m]));
    const reordered: StoredUserModel[] = [];
    for (const id of body.order) {
      const found = byId.get(id);
      if (found) {
        reordered.push(found);
        byId.delete(id);
      }
    }
    for (const remaining of byId.values()) {
      reordered.push(remaining);
    }
    return respondWithCookie(req, reordered);
  }

  const idx = stored.findIndex((m) => m.id === body.id);
  if (idx === -1) throw new ApiError("NOT_FOUND", "Model not found.");

  const current = stored[idx]!;
  let nextUrl = current.baseUrl;
  let nextHost = validateEndpointBaseUrl(current.baseUrl);
  if (body.baseUrl !== undefined) {
    nextHost = validateEndpointBaseUrl(body.baseUrl);
    if (!nextHost.ok) throw new ApiError("VALIDATION_ERROR", nextHost.error);
    nextUrl = nextHost.url;
  }

  const nextModel = body.model ?? current.model;
  const nextApiKey = body.clearApiKey
    ? ""
    : body.apiKey !== undefined && body.apiKey !== ""
      ? body.apiKey
      : current.apiKey;

  const updated: StoredUserModel = {
    ...current,
    label:
      body.label !== undefined
        ? body.label.trim() || `${nextHost.ok ? nextHost.host : ""} · ${nextModel}`
        : current.label,
    baseUrl: nextUrl,
    model: nextModel,
    apiKey: nextApiKey,
    enabled: body.enabled ?? current.enabled,
  };

  const next = stored.slice();
  next[idx] = updated;
  return respondWithCookie(req, next);
});

export const DELETE = route("ai.models.delete", async (req) => {
  await getDb();
  const { id } = parseQuery(req, DeleteQuerySchema);
  const stored = await getStoredUserModels();
  const next = stored.filter((m) => m.id !== id);
  return respondWithCookie(req, next);
});
