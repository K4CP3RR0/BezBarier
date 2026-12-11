import {
  decodeWalkingRoute,
  type Point,
} from "@/lib/walking-route";
import type { RoutingProfile } from "@/lib/routing-profile";

function isPoint(value: unknown): value is Point {
  if (
    !value ||
    typeof value !== "object" ||
    !("lat" in value) ||
    !("lng" in value)
  ) {
    return false;
  }
  const { lat, lng } = value;
  return (
    typeof lat === "number" &&
    Math.abs(lat) <= 90 &&
    typeof lng === "number" &&
    Math.abs(lng) <= 180
  );
}

function resolveProfile(value: unknown): RoutingProfile {
  return value === "wheelchair" ? "wheelchair" : "foot";
}

function routerTarget(profile: RoutingProfile): { host: string; port: number } {
  const inDocker = process.env.WALKING_ROUTER_IN_DOCKER === "true";
  if (profile === "wheelchair") {
    return {
      host: inDocker ? "walking-router-wheelchair" : "127.0.0.1",
      port: inDocker ? 5000 : 5001,
    };
  }
  return {
    host: inDocker ? "walking-router" : "127.0.0.1",
    port: 5000,
  };
}

/** OSRM URL profile segment — matches lua profile name used at extract. */
function osrmProfilePath(profile: RoutingProfile): string {
  return profile === "wheelchair" ? "wheelchair" : "foot";
}

async function fetchOsrmRoute(
  profile: RoutingProfile,
  points: string,
): Promise<{ ok: true; body: unknown } | { ok: false; status?: number }> {
  const { host, port } = routerTarget(profile);
  const url =
    `http://${host}:${port}/route/v1/${osrmProfilePath(profile)}/${points}` +
    `?geometries=geojson&overview=full&radiuses=500;500`;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 400 || response.ok) {
      const body = await response.json();
      return { ok: true, body };
    }
    return { ok: false, status: response.status };
  } catch {
    return { ok: false };
  }
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { start, end, profile: rawProfile } = body ?? {};
  if (
    !isPoint(start) ||
    !isPoint(end) ||
    (start.lat === end.lat && start.lng === end.lng)
  ) {
    return Response.json(
      { error: "Podaj dwa różne, prawidłowe punkty." },
      { status: 400 },
    );
  }

  const requested = resolveProfile(rawProfile);
  const points = [start, end]
    .map(({ lng, lat }) => `${lng.toFixed(6)},${lat.toFixed(6)}`)
    .join(";");

  let used: RoutingProfile = requested;
  let notice: string | null = null;
  let result = await fetchOsrmRoute(requested, points);

  // Wheelchair graph may be offline — fall back to foot with an explicit notice (a11y).
  if (!result.ok && requested === "wheelchair") {
    result = await fetchOsrmRoute("foot", points);
    if (result.ok) {
      used = "foot";
      notice =
        "Router dla wózka jest niedostępny — pokazano trasę pieszą. Uruchom walking-router-wheelchair lub przygotuj graf wheelchair.";
    }
  }

  if (result.ok) {
    const payload = result.body as { code?: string };
    if (payload?.code === "NoRoute" || payload?.code === "NoSegment") {
      return Response.json(
        {
          error:
            requested === "wheelchair"
              ? "Nie znaleziono trasy pod wózek między tymi punktami (poza grafem lub tylko schody)."
              : "Nie znaleziono trasy pieszej między tymi punktami.",
        },
        { status: 422 },
      );
    }
    try {
      return Response.json(
        decodeWalkingRoute(payload as Parameters<typeof decodeWalkingRoute>[0], {
          profile: used,
          notice,
        }),
      );
    } catch (error) {
      return Response.json(
        {
          error:
            error instanceof Error
              ? error.message
              : "Nie udało się odczytać trasy.",
        },
        { status: 422 },
      );
    }
  }

  return Response.json(
    { error: "Usługa trasowania jest chwilowo niedostępna." },
    { status: 503 },
  );
}
