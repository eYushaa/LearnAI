import crypto from "node:crypto";

export const DEMO_ACCOUNTS_COOKIE = "lp_demo_accounts";
export const DEMO_PROFILE_COOKIE = "lp_demo_profile";
export const DEMO_PROGRESS_COOKIE = "lp_demo_progress";
export const DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";
export const DEMO_ACCOUNT_EMAIL = "demo@linguapath.local";

/**
 * Secret used to sign DEMO MODE cookies. Uses a fixed fallback when
 * DEMO_SESSION_SECRET is unset so every serverless Lambda instance on Vercel
 * verifies signatures identically.
 */
export function getDemoSecret(): string {
  return process.env.DEMO_SESSION_SECRET?.trim() || "linguapath-demo-session-secret-v1";
}

export function signSignedPayload(payload: unknown): string {
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", getDemoSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}

export function verifySignedPayload<T>(raw: string | undefined): T | null {
  if (!raw) return null;
  const idx = raw.lastIndexOf(".");
  if (idx <= 0) return null;
  const encoded = raw.slice(0, idx);
  const sig = raw.slice(idx + 1);
  const expectedSig = crypto.createHmac("sha256", getDemoSecret()).update(encoded).digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    return JSON.parse(Buffer.from(encoded, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** Deterministic UUID derived from a namespace string so demo IDs match across Lambdas. */
export function deterministicUuid(namespace: string): string {
  const h = crypto.createHash("sha256").update(namespace).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers.get("x-forwarded-proto");
  if (proto) return proto.split(",")[0]?.trim() === "https";
  return req.url.startsWith("https://");
}

export function demoCookieOptions(req: Request, maxAgeSeconds = 60 * 60 * 24 * 14) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: isHttpsRequest(req),
    maxAge: maxAgeSeconds,
  };
}

export function hashDemoPassword(password: string, salt = crypto.randomBytes(16).toString("hex")): string {
  const hash = crypto.scryptSync(password, salt, 32).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyDemoPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 32);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}
