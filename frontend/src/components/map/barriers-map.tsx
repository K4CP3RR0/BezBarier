"use client";

import { useEffect, useRef, useState } from "react";
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  CircleMarker,
  Polyline,
  useMap,
  useMapEvents,
} from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet-rotate";
import type { BarrierNearby } from "@/lib/api";
import type { Point, WalkingRoute } from "@/lib/walking-route";
import { cn } from "@/lib/utils";

/** Extra MapContainer options from leaflet-rotate (not in react-leaflet types). */
type RotateMapOptions = {
  rotate?: boolean;
  touchRotate?: boolean;
  bearing?: number;
  pitch?: number;
  pitchDrag?: boolean;
  touchPitch?: boolean;
  rotateControl?: boolean | { closeOnZeroBearing?: boolean };
};

const barrierIcon = L.icon({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl:
    "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
  iconSize: [25, 41],
  iconAnchor: [12, 41],
  popupAnchor: [1, -34],
  shadowSize: [41, 41],
});

const barrierOnRouteIcon = L.divIcon({
  className: "",
  html: `<span style="display:block;width:18px;height:18px;border-radius:9999px;background:#ea580c;border:3px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.35)"></span>`,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
  popupAnchor: [0, -10],
});

const barrierSelectedIcon = L.divIcon({
  className: "",
  html: `<span class="bb-map-pin-selected" style="display:block;width:22px;height:22px;border-radius:9999px;background:#0f766e;border:3px solid #fff;box-shadow:0 0 0 6px rgba(15,118,110,.28)"></span>`,
  iconSize: [22, 22],
  iconAnchor: [11, 11],
  popupAnchor: [0, -12],
});

function Recenter({
  lat,
  lng,
  focusKey = 0,
}: {
  lat: number;
  lng: number;
  /** Bump to force center even when lat/lng unchanged (GPS FAB). */
  focusKey?: number;
}) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  useEffect(() => {
    if (focusKey === 0) return;
    // Locate FAB: bliżej (~16)
    map.setView([lat, lng], 16, { animate: true });
  }, [focusKey, lat, lng, map]);
  return null;
}

function RouteViewport({ route }: { route: WalkingRoute | null }) {
  const map = useMap();
  useEffect(() => {
    if (route) {
      map.fitBounds(route.points, {
        padding: [48, 48],
        paddingBottomRight: [48, 220],
        maxZoom: 17,
      });
    }
  }, [map, route]);
  return null;
}

function PointSelection({ onPick }: { onPick: (point: Point) => void }) {
  useMapEvents({ click: ({ latlng }) => onPick(latlng.wrap()) });
  return null;
}

function ViewTracker({
  onViewChange,
}: {
  onViewChange: (point: Point) => void;
}) {
  const map = useMap();
  const onViewChangeRef = useRef(onViewChange);
  onViewChangeRef.current = onViewChange;

  const emit = () => {
    const c = map.getCenter().wrap();
    onViewChangeRef.current({ lat: c.lat, lng: c.lng });
  };

  useMapEvents({
    moveend: emit,
    zoomend: emit,
  });

  useEffect(() => {
    emit();
  }, [map]);

  return null;
}

function MapReady() {
  const map = useMap();
  useEffect(() => {
    const invalidate = () => map.invalidateSize();
    const id = window.setTimeout(invalidate, 0);
    window.addEventListener("resize", invalidate);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("resize", invalidate);
    };
  }, [map]);
  return null;
}

type LeafletContainer = HTMLElement & { _leaflet_id?: number };

function scrubOrphanLeafletContainer(host: HTMLElement | null) {
  if (!host) return;
  const container = host.querySelector(
    ".leaflet-container",
  ) as LeafletContainer | null;
  if (!container?._leaflet_id) return;
  delete container._leaflet_id;
}

export type BarriersMapProps = {
  /** Map view center (search / area / locate). */
  lat: number;
  lng: number;
  /** Blue GPS dot — independent from view center. */
  userPosition?: Point | null;
  barriers: BarrierNearby[];
  onSelect?: (id: string) => void;
  onPick?: (point: Point) => void;
  /** When true, marker taps don't open barriers (pick mode). */
  pickActive?: boolean;
  onViewChange?: (point: Point) => void;
  start?: Point | null;
  end?: Point | null;
  route?: WalkingRoute | null;
  /** Barrier ids close to the active route */
  highlightIds?: ReadonlySet<string> | string[];
  selectedId?: string | null;
  className?: string;
  /** Increment to re-center on current lat/lng (locate button). */
  focusKey?: number;
};

export function BarriersMap({
  lat,
  lng,
  userPosition = null,
  barriers,
  onSelect,
  onPick,
  pickActive = false,
  onViewChange,
  start,
  end,
  route = null,
  highlightIds,
  selectedId = null,
  className,
  focusKey = 0,
}: BarriersMapProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const markerRefs = useRef<Record<string, L.Marker>>({});
  const [showMap, setShowMap] = useState(false);
  const highlighted =
    highlightIds instanceof Set
      ? highlightIds
      : new Set(highlightIds ?? []);

  useEffect(() => {
    setShowMap(true);
    return () => setShowMap(false);
  }, []);

  useEffect(() => {
    if (showMap) return;
    scrubOrphanLeafletContainer(hostRef.current);
  }, [showMap]);

  useEffect(() => {
    if (!selectedId) return;
    const marker = markerRefs.current[selectedId];
    if (marker) {
      const t = window.setTimeout(() => marker.openPopup(), 50);
      return () => window.clearTimeout(t);
    }
  }, [selectedId, showMap, barriers]);

  return (
    <div
      ref={hostRef}
      className={cn(
        "h-[420px] w-full overflow-hidden rounded-lg border border-border/80",
        className,
      )}
      role="application"
      aria-label="Interaktywna mapa — przesuwaj, powiększaj, obracaj dwoma palcami, wybieraj bariery"
    >
      {!showMap ? (
        <div
          className="flex h-full w-full items-center justify-center bg-muted/40 text-sm text-foreground"
          role="status"
          aria-busy="true"
          aria-live="polite"
        >
          Ładowanie mapy…
        </div>
      ) : (
        <MapContainer
          center={[lat, lng]}
          zoom={15}
          className="h-full w-full"
          scrollWheelZoom
          zoomControl={false}
          {...({
            rotate: true,
            touchRotate: true,
            bearing: 0,
            pitch: 0,
            pitchDrag: false,
            touchPitch: false,
            // Compass control: tap to reset north (Maps-like)
            rotateControl: { closeOnZeroBearing: false },
          } satisfies RotateMapOptions)}
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapReady />
          <Recenter lat={lat} lng={lng} focusKey={focusKey} />
          <RouteViewport route={route} />
          {onViewChange ? <ViewTracker onViewChange={onViewChange} /> : null}
          {onPick ? <PointSelection onPick={onPick} /> : null}
          {route ? (
            <>
              <Polyline
                positions={route.points}
                interactive={false}
                pathOptions={{ color: "white", weight: 10 }}
              />
              <Polyline
                positions={route.points}
                interactive={false}
                pathOptions={{ color: "#2563eb", weight: 5 }}
              />
            </>
          ) : null}

          {userPosition ? (
            <CircleMarker
              center={[userPosition.lat, userPosition.lng]}
              radius={9}
              pathOptions={{
                color: "#fff",
                weight: 3,
                fillColor: "#2563eb",
                fillOpacity: 1,
              }}
            >
              <Popup>Twoja pozycja</Popup>
            </CircleMarker>
          ) : null}
          {([["Start", start, "#0369a1"], ["Cel", end, "#9333ea"]] as const).map(
            ([label, point, fill]) =>
              point && (
                <CircleMarker
                  key={label}
                  center={[point.lat, point.lng]}
                  radius={10}
                  bubblingMouseEvents={false}
                  pathOptions={{
                    color: "white",
                    weight: 3,
                    fillColor: fill,
                    fillOpacity: 1,
                  }}
                >
                  <Popup>{label}</Popup>
                </CircleMarker>
              ),
          )}

          {barriers.map((b) => {
            const onRoute = highlighted.has(b.id);
            const selected = b.id === selectedId;
            const icon = selected
              ? barrierSelectedIcon
              : onRoute
                ? barrierOnRouteIcon
                : barrierIcon;
            return (
              <Marker
                key={b.id}
                position={[Number(b.lat), Number(b.lng)]}
                icon={icon}
                interactive={!pickActive}
                zIndexOffset={selected ? 800 : onRoute ? 600 : 0}
                ref={(marker) => {
                  if (marker) markerRefs.current[b.id] = marker;
                  else delete markerRefs.current[b.id];
                }}
                eventHandlers={{
                  click: () => {
                    if (pickActive) return;
                    onSelect?.(b.id);
                  },
                }}
              >
                <Popup>
                  <strong>{b.category_name}</strong>
                  {onRoute ? " · na trasie" : ""}
                  <br />
                  {b.description}
                  <br />
                  <span style={{ fontSize: 12, opacity: 0.75 }}>
                    {b.status_name}
                  </span>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      )}
    </div>
  );
}
