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
import type { BarrierNearby } from "@/lib/api";
import type { Point, WalkingRoute } from "@/lib/walking-route";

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

function Recenter({ lat, lng }: { lat: number; lng: number }) {
  const map = useMap();
  useEffect(() => {
    map.setView([lat, lng], map.getZoom(), { animate: true });
  }, [lat, lng, map]);
  return null;
}

function RouteViewport({ route }: { route: WalkingRoute | null }) {
  const map = useMap();
  useEffect(() => {
    if (route) map.fitBounds(route.points, { padding: [30, 30], maxZoom: 17 });
  }, [map, route]);
  return null;
}

function PointSelection({ onPick }: { onPick: (point: Point) => void }) {
  useMapEvents({ click: ({ latlng }) => onPick(latlng.wrap()) });
  return null;
}

/** Invalidate size after layout — avoids blank tiles on mobile / late flex. */
function MapReady() {
  const map = useMap();
  useEffect(() => {
    const id = window.setTimeout(() => map.invalidateSize(), 0);
    return () => window.clearTimeout(id);
  }, [map]);
  return null;
}

type LeafletContainer = HTMLElement & { _leaflet_id?: number };

/** Only after MapContainer is gone from the tree — never while it is mounted. */
function scrubOrphanLeafletContainer(host: HTMLElement | null) {
  if (!host) return;
  const container = host.querySelector(
    ".leaflet-container",
  ) as LeafletContainer | null;
  if (!container?._leaflet_id) return;
  delete container._leaflet_id;
}

export type BarriersMapProps = {
  lat: number;
  lng: number;
  hasPosition?: boolean;
  barriers: BarrierNearby[];
  onSelect?: (id: string) => void;
  onPick?: (point: Point) => void;
  start?: Point | null;
  end?: Point | null;
  route?: WalkingRoute | null;
};

export function BarriersMap({
  lat,
  lng,
  hasPosition = true,
  barriers,
  onSelect,
  onPick,
  start,
  end,
  route = null,
}: BarriersMapProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  // Defer MapContainer until after mount (Strict Mode / soft nav remounts).
  const [showMap, setShowMap] = useState(false);

  useEffect(() => {
    setShowMap(true);
    return () => setShowMap(false);
  }, []);

  // Scrub leftover Leaflet stamp only when the map is not rendered.
  useEffect(() => {
    if (showMap) return;
    scrubOrphanLeafletContainer(hostRef.current);
  }, [showMap]);

  return (
    <div
      ref={hostRef}
      className="h-[420px] w-full overflow-hidden rounded-lg border border-border/80"
    >
      {!showMap ? (
        <div
          className="flex h-full w-full items-center justify-center text-sm text-muted-foreground"
          role="status"
          aria-busy="true"
        >
          Ładowanie mapy…
        </div>
      ) : (
        <MapContainer
          center={[lat, lng]}
          zoom={15}
          className="h-full w-full"
          scrollWheelZoom
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <MapReady />
          <Recenter lat={lat} lng={lng} />
          <RouteViewport route={route} />
          {onPick ? <PointSelection onPick={onPick} /> : null}
          {route ? (
            <>
              <Polyline
                positions={route.points}
                interactive={false}
                pathOptions={{ color: "white", weight: 9 }}
              />
              <Polyline
                positions={route.points}
                interactive={false}
                pathOptions={{ color: "#2563eb", weight: 5 }}
              />
            </>
          ) : null}

          {hasPosition ? (
            <CircleMarker
              center={[lat, lng]}
              radius={8}
              pathOptions={{
                color: "#0f766e",
                fillColor: "#14b8a6",
                fillOpacity: 0.8,
              }}
            >
              <Popup>Twoja pozycja</Popup>
            </CircleMarker>
          ) : null}
          {([["Start", start], ["Cel", end]] as const).map(
            ([label, point]) =>
              point && (
                <CircleMarker
                  key={label}
                  center={[point.lat, point.lng]}
                  radius={9}
                  bubblingMouseEvents={false}
                  pathOptions={{
                    color: "white",
                    weight: 3,
                    fillColor: label === "Start" ? "#0369a1" : "#9333ea",
                    fillOpacity: 1,
                  }}
                >
                  <Popup>{label}</Popup>
                </CircleMarker>
              ),
          )}

          {barriers.map((b) => (
            <Marker
              key={b.id}
              position={[Number(b.lat), Number(b.lng)]}
              icon={barrierIcon}
              eventHandlers={{
                click: () => onSelect?.(b.id),
              }}
            >
              <Popup>
                <strong>{b.category_name}</strong>
                <br />
                {b.description}
                <br />
                <span style={{ fontSize: 12, opacity: 0.7 }}>
                  {b.status_name}
                </span>
              </Popup>
            </Marker>
          ))}
        </MapContainer>
      )}
    </div>
  );
}
