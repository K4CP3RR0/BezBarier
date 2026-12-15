/* BezBarier PWA — shell + map tiles + barrier reads.
 * Never cache Next runtime (/_next), RSC, same-origin /api, or auth. */
const SHELL_CACHE = "bezbarier-shell-v4";
const TILE_CACHE = "bezbarier-tiles-v4";
const API_CACHE = "bezbarier-api-v4";

/** Static shell only — do not precache /mapa (auth redirects break addAll). */
const SHELL = [
  "/",
  "/offline.html",
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
];

const TILE_MAX_ENTRIES = 320;
const API_MAX_AGE_MS = 24 * 60 * 60 * 1000;

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(SHELL_CACHE);
      await Promise.all(
        SHELL.map((url) => cache.add(url).catch(() => undefined)),
      );
    })(),
  );
  // Do not skipWaiting here — waiting state drives the in-app update banner.
});

self.addEventListener("activate", (event) => {
  const keep = new Set([SHELL_CACHE, TILE_CACHE, API_CACHE]);
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => !keep.has(key)).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  if (isMapTile(url)) {
    event.respondWith(cacheFirstTiles(request));
    return;
  }

  if (isBarrierReadApi(url)) {
    event.respondWith(networkFirstApi(request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  // Next.js chunks, RSC, App Router API — always network (avoids ChunkLoadError).
  if (isNextRuntime(request, url)) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigate(request));
    return;
  }

  if (isShellAsset(url)) {
    event.respondWith(cacheFirstShell(request));
  }
});

function isNextRuntime(request, url) {
  return (
    url.pathname.startsWith("/_next/") ||
    url.pathname.startsWith("/api/") ||
    request.headers.get("RSC") === "1" ||
    request.headers.get("Next-Router-Prefetch") === "1" ||
    request.headers.get("Next-Router-State-Tree") != null
  );
}

function isShellAsset(url) {
  return SHELL.some((path) => url.pathname === path);
}

function isMapTile(url) {
  const host = url.hostname;
  return (
    host === "tile.openstreetmap.org" ||
    host.endsWith(".tile.openstreetmap.org")
  );
}

/** Nearby barriers + categories only — never auth/session/mutations. */
function isBarrierReadApi(url) {
  if (url.pathname.includes("/api/auth")) return false;
  return url.pathname === "/barriers" || url.pathname === "/meta/categories";
}

async function cacheFirstShell(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(SHELL_CACHE);
    void cache.put(request, response.clone());
  }
  return response;
}

async function networkFirstNavigate(request) {
  try {
    const response = await fetch(request);
    if (response.ok) {
      const cache = await caches.open(SHELL_CACHE);
      const path = new URL(request.url).pathname;
      if (path === "/" || path === "/mapa") {
        void cache.put(path, response.clone());
      }
    }
    return response;
  } catch {
    return (
      (await caches.match(request)) ||
      (await caches.match("/mapa")) ||
      (await caches.match("/")) ||
      (await caches.match("/offline.html")) ||
      new Response("Offline", { status: 503, statusText: "Offline" })
    );
  }
}

async function cacheFirstTiles(request) {
  const cache = await caches.open(TILE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    // Opaque (no-CORS img) or CORS ok — both usable for Leaflet tiles.
    if (response.ok || response.type === "opaque") {
      void cache.put(request, response.clone()).then(() => trimCache(cache, TILE_MAX_ENTRIES));
    }
    return response;
  } catch (error) {
    if (cached) return cached;
    throw error;
  }
}

async function networkFirstApi(request) {
  const cache = await caches.open(API_CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) {
      const headers = new Headers(response.headers);
      headers.set("sw-cached-at", String(Date.now()));
      const body = await response.clone().blob();
      void cache.put(
        request,
        new Response(body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        }),
      );
    }
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached && !isExpired(cached, API_MAX_AGE_MS)) return cached;
    if (cached) return cached;
    return new Response("[]", {
      status: 200,
      headers: {
        "Content-Type": "application/json",
        "X-BezBarier-Offline": "1",
      },
    });
  }
}

function isExpired(response, maxAgeMs) {
  const stamped = response.headers.get("sw-cached-at");
  if (!stamped) return false;
  const at = Number(stamped);
  if (!Number.isFinite(at)) return false;
  return Date.now() - at > maxAgeMs;
}

async function trimCache(cache, maxEntries) {
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  const overflow = keys.length - maxEntries;
  await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
}
