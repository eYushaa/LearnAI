import "server-only";
import { ApiError } from "@/lib/api/http";
import {
  normalizeDatamuseResponse,
  normalizeDictionaryResponse,
  normalizeOpenLibraryResponse,
  normalizeWiktionaryResponse,
  type DictionaryEntry,
  type OpenBookItem,
} from "./open-apis-pure";

export type { DictionaryEntry, OpenBookItem };

const TIMEOUT_MS = 15000;

async function fetchWithTimeout(
  url: string,
  init: RequestInit & { next?: { revalidate?: number } },
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJsonWithRetry(url: string, init: RequestInit & { next?: { revalidate?: number } }): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(url, { ...init, signal: controller.signal });
      if (res.status >= 500 && attempt === 0) continue;
      return res;
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr;
}

export interface DictionaryLookupResult {
  found: boolean;
  entry: DictionaryEntry | null;
  provider: string;
  sourceUrl: string;
}

/**
 * Fetches word definitions, phonetics, audio URL, and synonyms using an
 * open-source zero-key fallback chain:
 *   1. Free Dictionary API (`api.dictionaryapi.dev`)
 *   2. Wiktionary REST API (`en.wiktionary.org`)
 *   3. Datamuse REST API (`api.datamuse.com`)
 */
export async function fetchDictionaryWord(word: string): Promise<DictionaryLookupResult> {
  const clean = word.trim().toLowerCase();
  let sawNotFound = false;

  // 1. Free Dictionary API
  try {
    const res = await fetchWithTimeout(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      {
        headers: { Accept: "application/json", "User-Agent": "LinguaPath/1.0" },
        next: { revalidate: 3600 },
      },
      5000,
    );
    if (res.ok) {
      const json: unknown = await res.json();
      const entry = normalizeDictionaryResponse(json);
      if (entry) {
        return {
          found: true,
          entry,
          provider: "Free Dictionary API",
          sourceUrl: "https://dictionaryapi.dev",
        };
      }
      sawNotFound = true;
    } else if (res.status === 404) {
      sawNotFound = true;
    }
  } catch {
    // Fall through to Wiktionary.
  }

  // 2. Wiktionary REST API
  try {
    const res = await fetchWithTimeout(
      `https://en.wiktionary.org/api/rest_v1/page/definition/${encodeURIComponent(clean)}`,
      {
        headers: {
          Accept: "application/json",
          "User-Agent": "LinguaPath/1.0 (https://linguapath.app)",
        },
        next: { revalidate: 3600 },
      },
      7000,
    );
    if (res.ok) {
      const json: unknown = await res.json();
      const entry = normalizeWiktionaryResponse(clean, json);
      if (entry) {
        return {
          found: true,
          entry,
          provider: "Wiktionary REST API",
          sourceUrl: "https://en.wiktionary.org",
        };
      }
      sawNotFound = true;
    } else if (res.status === 404) {
      sawNotFound = true;
    }
  } catch {
    // Fall through to Datamuse.
  }

  // 3. Datamuse REST API
  try {
    const res = await fetchWithTimeout(
      `https://api.datamuse.com/words?sp=${encodeURIComponent(clean)}&md=dp&max=1`,
      {
        headers: { Accept: "application/json", "User-Agent": "LinguaPath/1.0" },
        next: { revalidate: 3600 },
      },
      6000,
    );
    if (res.ok) {
      const json: unknown = await res.json();
      const entry = normalizeDatamuseResponse(clean, json);
      if (entry) {
        return {
          found: true,
          entry,
          provider: "Datamuse REST API",
          sourceUrl: "https://www.datamuse.com/api/",
        };
      }
      sawNotFound = true;
    }
  } catch {
    // All upstreams failed.
  }

  if (sawNotFound) {
    return {
      found: false,
      entry: null,
      provider: "Wiktionary REST API",
      sourceUrl: "https://en.wiktionary.org",
    };
  }

  throw new ApiError("UPSTREAM_ERROR", "Dictionary API is temporarily unavailable.");
}

/**
 * Searches reading materials & language books from the open-source Open Library
 * REST API (`https://openlibrary.org/search.json`).
 */
export async function fetchOpenLibraryBooks(query: string, limit = 8): Promise<OpenBookItem[]> {
  const clean = query.trim();
  const capped = Math.max(1, Math.min(12, Math.round(limit)));

  try {
    const url =
      `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}` +
      `&limit=${capped}` +
      `&fields=key,title,author_name,first_publish_year,cover_i,edition_count,subject`;

    const res = await fetchJsonWithRetry(url, {
      headers: { Accept: "application/json", "User-Agent": "LinguaPath/1.0" },
      next: { revalidate: 3600 },
    });

    if (!res.ok) {
      throw new ApiError("UPSTREAM_ERROR", "Open Library API is temporarily unavailable.");
    }
    const json: unknown = await res.json();
    return normalizeOpenLibraryResponse(json);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("UPSTREAM_ERROR", "Could not reach Open Library API.");
  }
}
