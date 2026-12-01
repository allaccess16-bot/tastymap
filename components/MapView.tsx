"use client";
import { useEffect } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CATEGORY_COLOR, HQ, LANDMARKS, RADIUS_KM } from "@/lib/config";
import type { Restaurant } from "@/lib/types";

const hqIcon = L.divIcon({
  className: "",
  html: `<div class="hq-pin"><span>HQ</span></div>`,
  iconSize: [40, 40],
  iconAnchor: [20, 20],
});

function pinIcon(r: Restaurant, active: boolean) {
  const color = CATEGORY_COLOR[r.category] ?? "#868e96";
  const label = r.review_count ? r.avg_rating.toFixed(1) : "";
  return L.divIcon({
    className: "",
    html: `<div class="pin${active ? " active" : ""}${r.location_verified ? "" : " approx"}" style="--c:${color}">${
      r.good_for_vip ? '<i class="vip">VIP</i>' : ""
    }<b>${label || "•"}</b></div>`,
    iconSize: [30, 30],
    iconAnchor: [15, 30],
  });
}

function FlyTo({ target }: { target: Restaurant | null }) {
  const map = useMap();
  useEffect(() => {
    if (target) map.flyTo([target.lat, target.lng], Math.max(map.getZoom(), 16), { duration: 0.6 });
  }, [target, map]);
  return null;
}

function ClickPicker({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

export default function MapView(props: {
  restaurants: Restaurant[];
  selected: Restaurant | null;
  onSelect: (r: Restaurant) => void;
  picking: boolean;
  picked: { lat: number; lng: number } | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const { restaurants, selected, onSelect, picking, picked, onPick } = props;
  return (
    <MapContainer center={[HQ.lat - 0.008, HQ.lng + 0.005]} zoom={14} className={`map${picking ? " picking" : ""}`} zoomControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <Circle center={[HQ.lat, HQ.lng]} radius={RADIUS_KM * 1000} pathOptions={{ color: "#008485", weight: 1.5, dashArray: "6 6", fillOpacity: 0.03 }} />
      <Marker position={[HQ.lat, HQ.lng]} icon={hqIcon} zIndexOffset={1000}>
        <Tooltip direction="top" offset={[0, -18]}>{HQ.name}</Tooltip>
      </Marker>
      {LANDMARKS.map((l) => (
        <CircleMarker key={l.name} center={[l.lat, l.lng]} radius={4} pathOptions={{ color: "#495057", weight: 1, fillOpacity: 0.6 }}>
          <Tooltip permanent direction="right" className="landmark-label">{l.name}</Tooltip>
        </CircleMarker>
      ))}
      {restaurants.map((r) => (
        <Marker
          key={r.id}
          position={[r.lat, r.lng]}
          icon={pinIcon(r, selected?.id === r.id)}
          zIndexOffset={selected?.id === r.id ? 900 : 0}
          eventHandlers={{ click: () => !picking && onSelect(r) }}
        >
          <Tooltip direction="top" offset={[0, -28]}>
            {r.name}
            {r.review_count ? ` ★${r.avg_rating.toFixed(1)}` : ""}
          </Tooltip>
        </Marker>
      ))}
      {picked && <CircleMarker center={[picked.lat, picked.lng]} radius={10} pathOptions={{ color: "#e03131", weight: 3, fillOpacity: 0.3 }} />}
      <FlyTo target={selected} />
      {picking && <ClickPicker onPick={onPick} />}
    </MapContainer>
  );
}
