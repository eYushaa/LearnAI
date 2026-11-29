import "server-only";
import { ApiError } from "@/lib/api/http";
import {
  normalizeDictionaryResponse,
  normalizeOpenLibraryResponse,
  type DictionaryEntry,
  type OpenBookItem,
} from "./open-apis-pure";

export type { DictionaryEntry, OpenBookItem };

const TIMEOUT_MS = 15000;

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

/**
 * Fetches word definitions, phonetics, audio URL, and synonyms from the
 * open-source Free Dictionary API (`https://dictionaryapi.dev`).
 */
export async function fetchDictionaryWord(
  word: string,
): Promise<{ found: boolean; entry: DictionaryEntry | null }> {
  const clean = word.trim().toLowerCase();
  try {
    const res = await fetchJsonWithRetry(
      `https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(clean)}`,
      { next: { revalidate: 3600 } },
    );

    if (res.status === 404) {
      return { found: false, entry: null };
    }
    if (!res.ok) {
      throw new ApiError("UPSTREAM_ERROR", "Dictionary API is temporarily unavailable.");
    }
    const json: unknown = await res.json();
    const entry = normalizeDictionaryResponse(json);
    return { found: Boolean(entry), entry };
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError("UPSTREAM_ERROR", "Could not reach Free Dictionary API.");
  }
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
