import { z } from "zod";
import { ok, parseQuery, route } from "@/lib/api/http";
import { fetchOpenLibraryBooks } from "@/lib/external/open-apis";

const QuerySchema = z.object({
  q: z.string().trim().min(1).max(80),
  limit: z.coerce.number().int().min(1).max(12).default(8),
});

export const GET = route("open.books", async (req) => {
  const { q, limit } = parseQuery(req, QuerySchema);
  const items = await fetchOpenLibraryBooks(q, limit);

  return ok(
    {
      provider: "Open Library REST API",
      sourceUrl: "https://openlibrary.org",
      query: q,
      items,
    },
    {
      headers: {
        "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
      },
    },
  );
});
