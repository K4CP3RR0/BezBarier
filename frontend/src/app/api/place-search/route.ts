type NominatimResult = {
  place_id?: number;
  display_name?: string;
  lat?: string;
  lon?: string;
};

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const query = typeof body?.query === "string" ? body.query.trim() : "";
  if (query.length < 3 || query.length > 120) {
    return Response.json({ error: "Wpisz od 3 do 120 znaków." }, { status: 400 });
  }

  const host = process.env.PLACE_SEARCH_IN_DOCKER === "true" ? "place-search" : "127.0.0.1";
  const url = new URL(`http://${host}:8080/search`);
  url.search = new URLSearchParams({
    q: query,
    format: "jsonv2",
    limit: "5",
    countrycodes: "pl",
    "accept-language": "pl",
  }).toString();

  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(7000),
    });
    if (!response.ok) throw new Error("Nominatim unavailable");
    const results: NominatimResult[] = await response.json();
    if (!Array.isArray(results)) throw new Error("Invalid Nominatim result");
    const places = results.flatMap((result) => {
      const lat = Number(result.lat);
      const lng = Number(result.lon);
      if (!result.display_name || !result.lat || !result.lon ||
        !Number.isSafeInteger(result.place_id) || !(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) {
        return [];
      }
      return [{ id: result.place_id, label: result.display_name, lat, lng }];
    });
    return Response.json({ places });
  } catch {
    return Response.json({ error: "Wyszukiwanie miejsc jest chwilowo niedostępne." }, { status: 503 });
  }
}
