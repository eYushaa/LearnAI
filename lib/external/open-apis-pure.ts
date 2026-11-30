export interface DictionaryDefinition {
  definition: string;
  example?: string;
  synonyms: string[];
  antonyms: string[];
}

export interface DictionaryMeaning {
  partOfSpeech: string;
  definitions: DictionaryDefinition[];
}

export interface DictionaryEntry {
  word: string;
  phonetic: string | null;
  audioUrl: string | null;
  meanings: DictionaryMeaning[];
}

export interface OpenBookItem {
  key: string;
  title: string;
  authors: string[];
  firstPublishYear: number | null;
  editionCount: number | null;
  coverUrl: string | null;
  subjects: string[];
  openLibraryUrl: string;
}

/**
 * Normalizes a Free Dictionary API (`api.dictionaryapi.dev`) JSON payload
 * into a clean, bounded structure. Pure function so it can be unit-tested.
 */
export function normalizeDictionaryResponse(raw: unknown): DictionaryEntry | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const first = raw[0] as Record<string, unknown> | null;
  if (!first || typeof first !== "object" || typeof first.word !== "string") return null;

  const phonetics = Array.isArray(first.phonetics) ? (first.phonetics as Record<string, unknown>[]) : [];
  const phoneticText =
    (typeof first.phonetic === "string" && first.phonetic.trim()) ||
    phonetics.find((p) => typeof p?.text === "string" && p.text.trim())?.text?.toString().trim() ||
    null;

  let audioUrl: string | null = null;
  for (const p of phonetics) {
    if (typeof p?.audio === "string" && p.audio.trim().startsWith("http")) {
      audioUrl = p.audio.trim();
      break;
    }
  }

  const rawMeanings = Array.isArray(first.meanings) ? (first.meanings as Record<string, unknown>[]) : [];
  const meanings: DictionaryMeaning[] = rawMeanings
    .filter((m) => typeof m?.partOfSpeech === "string" && Array.isArray(m.definitions))
    .slice(0, 5)
    .map((m) => {
      const defs = (m.definitions as Record<string, unknown>[])
        .filter((d) => typeof d?.definition === "string" && d.definition.trim().length > 0)
        .slice(0, 3)
        .map((d) => ({
          definition: String(d.definition).trim(),
          example: typeof d.example === "string" && d.example.trim() ? d.example.trim() : undefined,
          synonyms: Array.isArray(d.synonyms)
            ? d.synonyms.filter((s): s is string => typeof s === "string").slice(0, 5)
            : [],
          antonyms: Array.isArray(d.antonyms)
            ? d.antonyms.filter((s): s is string => typeof s === "string").slice(0, 5)
            : [],
        }));

      // Fall back to meaning-level synonyms/antonyms if definition-level lists are empty.
      const topSynonyms = Array.isArray(m.synonyms)
        ? m.synonyms.filter((s): s is string => typeof s === "string").slice(0, 5)
        : [];
      if (defs[0] && defs[0].synonyms.length === 0 && topSynonyms.length > 0) {
        defs[0].synonyms = topSynonyms;
      }

      return {
        partOfSpeech: String(m.partOfSpeech).trim(),
        definitions: defs,
      };
    })
    .filter((m) => m.definitions.length > 0);

  if (meanings.length === 0) return null;

  return {
    word: first.word.trim(),
    phonetic: phoneticText,
    audioUrl,
    meanings,
  };
}

/**
 * Strips HTML tags and decodes common HTML entities returned by Wiktionary REST API.
 */
export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number(dec);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Normalizes a Wiktionary REST API (`/api/rest_v1/page/definition/{word}`) payload
 * into a bounded `DictionaryEntry`. Pure function for unit testing.
 */
export function normalizeWiktionaryResponse(word: string, raw: unknown): DictionaryEntry | null {
  if (!raw || typeof raw !== "object") return null;
  const enList = (raw as { en?: unknown }).en;
  if (!Array.isArray(enList) || enList.length === 0) return null;

  const meanings: DictionaryMeaning[] = [];
  for (const item of enList) {
    if (!item || typeof item !== "object") continue;
    const m = item as Record<string, unknown>;
    const pos = typeof m.partOfSpeech === "string" ? m.partOfSpeech.trim() : "";
    if (!pos || !Array.isArray(m.definitions)) continue;

    const defs: DictionaryDefinition[] = [];
    for (const rawDef of m.definitions) {
      if (!rawDef || typeof rawDef !== "object") continue;
      const d = rawDef as Record<string, unknown>;
      if (typeof d.definition !== "string") continue;
      const cleanDef = stripHtml(d.definition);
      if (!cleanDef) continue;

      let example: string | undefined;
      if (Array.isArray(d.examples)) {
        for (const ex of d.examples) {
          if (typeof ex === "string") {
            const cleanEx = stripHtml(ex);
            if (cleanEx) {
              example = cleanEx;
              break;
            }
          }
        }
      }
      if (!example && Array.isArray(d.parsedExamples)) {
        for (const pe of d.parsedExamples) {
          if (pe && typeof pe === "object" && typeof (pe as Record<string, unknown>).example === "string") {
            const cleanEx = stripHtml(String((pe as Record<string, unknown>).example));
            if (cleanEx) {
              example = cleanEx;
              break;
            }
          }
        }
      }

      defs.push({
        definition: cleanDef,
        example,
        synonyms: [],
        antonyms: [],
      });
      if (defs.length >= 3) break;
    }

    if (defs.length > 0) {
      meanings.push({ partOfSpeech: pos, definitions: defs });
      if (meanings.length >= 5) break;
    }
  }

  if (meanings.length === 0) return null;
  return {
    word: word.trim(),
    phonetic: null,
    audioUrl: null,
    meanings,
  };
}

const DATAMUSE_POS: Record<string, string> = {
  n: "noun",
  v: "verb",
  adj: "adjective",
  adv: "adverb",
};

/**
 * Normalizes a Datamuse REST API (`/words?sp={word}&md=dp&max=1`) JSON payload
 * into a bounded `DictionaryEntry`. Pure function for unit testing.
 */
export function normalizeDatamuseResponse(word: string, raw: unknown): DictionaryEntry | null {
  if (!Array.isArray(raw) || raw.length === 0) return null;
  const first = raw[0] as Record<string, unknown> | null;
  if (!first || typeof first !== "object" || typeof first.word !== "string") return null;

  const cleanTarget = word.trim().toLowerCase();
  if (first.word.trim().toLowerCase() !== cleanTarget) return null;
  if (!Array.isArray(first.defs) || first.defs.length === 0) return null;

  const grouped = new Map<string, DictionaryDefinition[]>();
  for (const item of first.defs) {
    if (typeof item !== "string") continue;
    const tabIdx = item.indexOf("\t");
    if (tabIdx <= 0) continue;
    const rawPos = item.slice(0, tabIdx).trim().toLowerCase();
    const defText = item.slice(tabIdx + 1).trim();
    if (!defText) continue;

    const pos = DATAMUSE_POS[rawPos] ?? "other";
    const bucket = grouped.get(pos) ?? [];
    if (!grouped.has(pos) && grouped.size >= 5) continue;
    if (bucket.length < 3) {
      bucket.push({
        definition: defText,
        synonyms: [],
        antonyms: [],
      });
      grouped.set(pos, bucket);
    }
  }

  if (grouped.size === 0) return null;
  const meanings: DictionaryMeaning[] = Array.from(grouped.entries()).map(([partOfSpeech, definitions]) => ({
    partOfSpeech,
    definitions,
  }));

  return {
    word: first.word.trim(),
    phonetic: null,
    audioUrl: null,
    meanings,
  };
}

/**
 * Normalizes an Open Library Search REST API (`openlibrary.org/search.json`)
 * response into bounded book cards. Pure function for unit testing.
 */
export function normalizeOpenLibraryResponse(raw: unknown): OpenBookItem[] {
  if (!raw || typeof raw !== "object") return [];
  const docs = (raw as { docs?: unknown }).docs;
  if (!Array.isArray(docs)) return [];

  const items: OpenBookItem[] = [];
  for (const doc of docs) {
    if (!doc || typeof doc !== "object") continue;
    const r = doc as Record<string, unknown>;
    if (typeof r.key !== "string" || typeof r.title !== "string") continue;

    const coverId = typeof r.cover_i === "number" && Number.isFinite(r.cover_i) ? r.cover_i : null;
    const authors = Array.isArray(r.author_name)
      ? r.author_name.filter((a): a is string => typeof a === "string").slice(0, 2)
      : [];
    const subjects = Array.isArray(r.subject)
      ? r.subject.filter((s): s is string => typeof s === "string").slice(0, 3)
      : [];

    items.push({
      key: r.key,
      title: r.title.trim(),
      authors,
      firstPublishYear: typeof r.first_publish_year === "number" ? r.first_publish_year : null,
      editionCount: typeof r.edition_count === "number" ? r.edition_count : null,
      coverUrl: coverId ? `https://covers.openlibrary.org/b/id/${coverId}-M.jpg` : null,
      subjects,
      openLibraryUrl: `https://openlibrary.org${r.key.startsWith("/") ? r.key : `/${r.key}`}`,
    });
  }
  return items;
}
