import { z } from "zod";
import { ok, parseQuery, route } from "@/lib/api/http";
import { fetchDictionaryWord } from "@/lib/external/open-apis";

const QuerySchema = z.object({
  word: z
    .string()
    .trim()
    .min(1)
    .max(60)
    .regex(/^[a-zA-Z\s'-]+$/, "Use English letters, spaces, apostrophes, or hyphens."),
});

export const GET = route("open.dictionary", async (req) => {
  const { word } = parseQuery(req, QuerySchema);
  const { found, entry } = await fetchDictionaryWord(word);

  return ok(
    {
      provider: "Free Dictionary API",
      sourceUrl: "https://dictionaryapi.dev",
      found,
      entry,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
});
