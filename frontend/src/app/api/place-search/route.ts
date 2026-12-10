type NominatimAddress = {
  road?: string;
  pedestrian?: string;
  footway?: string;
  path?: string;
  house_number?: string;
  neighbourhood?: string;
  suburb?: string;
  city?: string;
  town?: string;
  village?: string;
  municipality?: string;
  postcode?: string;
  amenity?: string;
  shop?: string;
  tourism?: string;
  building?: string;
};

type NominatimResult = {
  place_id?: number;
  display_name?: string;
  name?: string;
  lat?: string;
  lon?: string;
  type?: string;
  addresstype?: string;
  address?: NominatimAddress;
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
  if (process.env.PLACE_SEARCH_IN_DOCKER === "true") {
    return ["http://place-search:8080", "http://127.0.0.1:8080"];
  }
  return ["http://127.0.0.1:8080", "http://place-search:8080"];
}

/** Short PL label: "Gdańska 12, Bydgoszcz" instead of full OSM dump. */
function formatPlaceLabel(result: NominatimResult): string {
  const address = result.address;
  if (address) {
    const street =
      address.road ||
      address.pedestrian ||
      address.footway ||
      address.path ||
      undefined;
    const poi =
      result.name ||
      address.amenity ||
      address.shop ||
      address.tourism ||
      address.building;
    const city =
      address.city ||
      address.town ||
      address.village ||
      address.municipality;
    const district = address.suburb || address.neighbourhood;

    const head: string[] = [];
    if (poi && poi !== street) head.push(poi);
    if (street) {
      head.push(
        address.house_number
          ? `${street} ${address.house_number}`
          : street,
      );
    } else if (!head.length && result.name) {
      head.push(result.name);
    }

    const tail = [district, city].filter(
      (part): part is string =>
        typeof part === "string" && part.length > 0 && !head.includes(part),
    );
    const label = [...head, ...tail].join(", ");
    if (label) return label;
  }

  // Fallback: first 2–3 comma segments of display_name
  const parts = (result.display_name ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.slice(0, 3).join(", ") || result.display_name || "Miejsce";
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
    addressdetails: "1",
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
        return [
          {
            id: result.place_id,
            label: formatPlaceLabel(result),
            lat,
            lng,
          },
        ];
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
