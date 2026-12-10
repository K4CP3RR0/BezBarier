type NominatimResult = {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
};

function nominatimHosts(): string[] {
  const fromUrl = process.env.PLACE_SEARCH_URL?.trim();
  if (fromUrl) {
    try {
      return [new URL(fromUrl).origin];
    } catch {
      /* fall through */
    }
  }
  // Docker front → place-search DNS; local Next → 127.0.0.1 (mapped port).
  // Try both so a missing PLACE_SEARCH_IN_DOCKER on prod still works when
  // the container shares bezbarier_app-net with Nominatim.
  if (process.env.PLACE_SEARCH_IN_DOCKER === "true") {
    return ["http://place-search:8080", "http://127.0.0.1:8080"];
  }
  return ["http://127.0.0.1:8080", "http://place-search:8080"];
}

async function searchOne(
  base: string,
  query: string,
  signal: AbortSignal,
): Promise<NominatimResult[]> {
  const url = new URL("/search", base.endsWith("/") ? base : `${base}/`);
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    countrycodes: "pl",
    "accept-language": "pl",
  }).toString();

  const response = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal,
  });
  if (!response.ok) throw new Error("Nominatim unavailable");
  const results: NominatimResult[] = await response.json();
  if (!Array.isArray(results)) throw new Error("Invalid Nominatim result");
  return results;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (query.length < 3 || query.length > 120) {
    return Response.json({ error: "Wpisz od 3 do 120 znaków." }, { status: 400 });
  }

  const hosts = nominatimHosts();
  let lastError: unknown;

  for (const base of hosts) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const results = await searchOne(base, query, controller.signal);
      const places = results.flatMap((result) => {
        const lat = Number(result.lat);
        const lng = Number(result.lon);
        if (
          !result.display_name ||
          !result.lat ||
          !result.lon ||
          !Number.isSafeInteger(result.place_id) ||
          !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)
        ) {
          return [];
        }
        return [{ id: result.place_id, label: result.display_name, lat, lng }];
      });
      return Response.json({ places });
    } catch (error) {
      lastError = error;
    } finally {
      clearTimeout(timer);
    }
  }

  console.error("place-search failed", { hosts, lastError });
  return Response.json(
    { error: "Wyszukiwanie miejsc jest chwilowo niedostępne." },
    { status: 503 },
  );
}
