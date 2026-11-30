"use client";

import type { Dictionary } from "@/lib/i18n";

/** Error thrown by apiFetch with the server's error code. */
export class ApiClientError extends Error {
  constructor(
    public code: string,
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

/**
 * Typed fetch wrapper for the app's JSON API envelope.
 * Throws ApiClientError for non-2xx responses and network failures.
 */
export async function apiFetch<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, headers, ...rest } = init ?? {};
  let res: Response;
  try {
    res = await fetch(url, {
      ...rest,
      headers: {
        ...(json !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      body: json !== undefined ? JSON.stringify(json) : rest.body,
    });
  } catch {
    throw new ApiClientError("NETWORK_ERROR", "Network error", 0);
  }
  let payload: { data?: T; error?: { code: string; message: string } } | null = null;
  try {
    payload = await res.json();
  } catch {
    payload = null;
  }
  if (!res.ok || !payload || payload.error) {
    throw new ApiClientError(
      payload?.error?.code ?? "INTERNAL_ERROR",
      payload?.error?.message ?? `Request failed (${res.status})`,
      res.status,
    );
  }
  return payload.data as T;
}

const GENERIC_API_MESSAGES = new Set([
  "Rate limit exceeded for this operation. Please try again later.",
  "Too many requests from your account for this operation. Please wait a moment.",
  "The AI provider is rate limiting requests. Please wait a moment.",
  "The AI service is temporarily unavailable. Please try again.",
  "The AI returned an invalid response. Please try again.",
]);

/** Maps an API error to a human-readable, localized message. */
export function errorMessage(err: unknown, t: Dictionary): string {
  const e = t.common.errors;
  if (!(err instanceof ApiClientError)) return e.generic;
  const detail = err.message && !GENERIC_API_MESSAGES.has(err.message) ? ` (${err.message})` : "";
  switch (err.code) {
    case "NETWORK_ERROR":
      return e.network;
    case "UNAUTHORIZED":
      return e.unauthorized;
    case "RATE_LIMITED":
      return `${e.rateLimited}${detail}`;
    case "AI_UNAVAILABLE":
      return `${e.aiUnavailable}${detail}`;
    case "AI_INVALID_RESPONSE":
      return `${e.aiInvalid}${detail}`;
    case "AI_NOT_CONFIGURED":
      return e.aiNotConfigured;
    case "DATABASE_ERROR":
      return err.message && err.message !== "A database error occurred." ? err.message : e.database;
    case "VALIDATION_ERROR":
      return err.message && err.message !== "Invalid request." ? err.message : e.validation;
    case "NOT_FOUND":
      return e.notFound;
    default:
      return err.message || e.generic;
  }
}

/** Generates an idempotency key for expensive, non-repeatable operations. */
export function newIdempotencyKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
