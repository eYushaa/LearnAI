import "server-only";
import { NextResponse } from "next/server";
import { z, ZodError, type ZodType } from "zod";
import { AuthError } from "@/lib/auth/session";
import { AIError } from "@/lib/ai/errors";

/**
 * Consistent JSON envelope for every API route:
 *   success → { data: T }
 *   failure → { error: { code, message, details? } }
 */
export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "VALIDATION_ERROR"
  | "RATE_LIMITED"
  | "CONFLICT"
  | "AI_UNAVAILABLE"
  | "AI_INVALID_RESPONSE"
  | "AI_NOT_CONFIGURED"
  | "UPSTREAM_ERROR"
  | "DATABASE_ERROR"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL_ERROR";

const STATUS: Record<ErrorCode, number> = {
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  VALIDATION_ERROR: 400,
  RATE_LIMITED: 429,
  CONFLICT: 409,
  AI_UNAVAILABLE: 503,
  AI_INVALID_RESPONSE: 502,
  AI_NOT_CONFIGURED: 503,
  UPSTREAM_ERROR: 502,
  DATABASE_ERROR: 500,
  PAYLOAD_TOO_LARGE: 413,
  INTERNAL_ERROR: 500,
};

export class ApiError extends Error {
  constructor(
    public code: ErrorCode,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export class DbError extends Error {
  public readonly operation: string;
  public readonly code: string | null;

  constructor(operation: string, cause?: { message?: string; code?: string } | null) {
    super(`${operation}: ${cause?.code ?? ""} ${cause?.message ?? "unknown"}`.trim());
    this.operation = operation;
    this.code = cause?.code ?? null;
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function fail(code: ErrorCode, message: string, details?: unknown, headers?: HeadersInit) {
  return NextResponse.json({ error: { code, message, details } }, { status: STATUS[code], headers });
}

const MAX_BODY_BYTES = 64 * 1024;

/** Parses and validates a JSON body with a hard size limit. */
export async function parseBody<S extends ZodType>(req: Request, schema: S): Promise<z.infer<S>> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new ApiError("PAYLOAD_TOO_LARGE", "Request body is too large.");
  let json: unknown;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    throw new ApiError("VALIDATION_ERROR", "Request body must be valid JSON.");
  }
  return schema.parse(json);
}

export function parseQuery<S extends ZodType>(req: Request, schema: S): z.infer<S> {
  const params = Object.fromEntries(new URL(req.url).searchParams.entries());
  return schema.parse(params);
}

type Handler<C> = (req: Request, ctx: C) => Promise<Response>;

/**
 * Wraps a route handler with uniform error mapping and safe logging.
 * Logs only error codes/messages — never request bodies, prompts or keys.
 */
export function route<C = unknown>(name: string, handler: Handler<C>): Handler<C> {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (err) {
      if (err instanceof ApiError) return fail(err.code, err.message, err.details);
      if (err instanceof AuthError) return fail("UNAUTHORIZED", "Authentication required.");
      if (err instanceof ZodError) {
        return fail(
          "VALIDATION_ERROR",
          "Invalid request.",
          err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
        );
      }
      if (err instanceof AIError) {
        console.error(`[api:${name}] ai_error kind=${err.kind} status=${err.status ?? "-"} detail=${err.message}`);
        if (err.kind === "not_configured") return fail("AI_NOT_CONFIGURED", "The AI provider is not configured.");
        if (err.kind === "invalid_response") {
          return fail(
            "AI_INVALID_RESPONSE",
            err.message || "The AI returned an invalid response. Please try again.",
          );
        }
        if (err.kind === "rate_limited") {
          return fail(
            "RATE_LIMITED",
            err.message || "The AI provider is rate limiting requests. Please wait a moment.",
          );
        }
        return fail("AI_UNAVAILABLE", err.message || "The AI service is temporarily unavailable. Please try again.");
      }
      if (err instanceof DbError) {
        console.error(`[api:${name}] db_error ${err.message}`);
        return fail("DATABASE_ERROR", "A database error occurred.");
      }
      console.error(`[api:${name}] unexpected`, err instanceof Error ? err.message : "unknown");
      return fail("INTERNAL_ERROR", "Something went wrong.");
    }
  };
}
