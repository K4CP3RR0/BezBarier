import { decodeWalkingRoute, type Point } from "@/lib/walking-route";

function isPoint(value: unknown): value is Point {
  if (!value || typeof value !== "object" || !("lat" in value) || !("lng" in value)) {
    return false;
  }
  const { lat, lng } = value;
  return typeof lat === "number" && Math.abs(lat) <= 90 &&
    typeof lng === "number" && Math.abs(lng) <= 180;
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const { start, end } = body ?? {};
  if (!isPoint(start) || !isPoint(end) || (start.lat === end.lat && start.lng === end.lng)) {
    return Response.json({ error: "Podaj dwa różne, prawidłowe punkty." }, { status: 400 });
  }

  // Only talk to the team's own OSRM instance on the host or Docker network.
  const host = process.env.WALKING_ROUTER_IN_DOCKER === "true"
    ? "walking-router"
    : "127.0.0.1";
  const points = [start, end].map(({ lng, lat }) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join(";");
  // 500 m snap — 100 m too tight for plaza / park pins off the footway graph
  const url = `http://${host}:5000/route/v1/foot/${points}?geometries=geojson&overview=full&radiuses=500;500`;

  try {
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (response.status === 400 || response.ok) {
      const result = await response.json();
      if (result?.code === "NoRoute" || result?.code === "NoSegment") {
        return Response.json({ error: "Nie znaleziono trasy pieszej między tymi punktami." }, { status: 422 });
      }
      if (response.ok) return Response.json(decodeWalkingRoute(result));
    }
  } catch {
    // OSRM may be stopped or rebuilding its dataset.
  }
  return Response.json({ error: "Usługa trasowania jest chwilowo niedostępna." }, { status: 503 });
}
