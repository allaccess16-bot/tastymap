"use client";
import { useEffect, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { CATEGORY_COLOR, CATEGORY_EMOJI, HQ, LANDMARKS, RADIUS_KM } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";

const DESKTOP = 820;
const PANEL_W = 420; // 좌측 플로팅 패널 폭 + 여백

/** 데스크톱에서는 좌측 패널에 가리지 않도록 지도 중심을 오른쪽으로 보정 */
function offsetCenter(map: L.Map, latlng: L.LatLngExpression, zoom: number) {
  if (typeof window === "undefined" || window.innerWidth <= DESKTOP) return L.latLng(latlng);
  const pt = map.project(latlng, zoom).subtract([PANEL_W / 2, 0]);
  return map.unproject(pt, zoom);
}

const hqIcon = L.divIcon({
  className: "",
  html: `<div class="hq-marker"><div class="hq-pulse"></div><div class="hq-badge"><img src="/hana-symbol.png" alt="" /></div><div class="hq-label">하나금융그룹 청라 HQ</div></div>`,
  iconSize: [48, 48],
  iconAnchor: [24, 24],
});

function pinIcon(r: Restaurant, active: boolean) {
  const color = CATEGORY_COLOR[r.category] ?? "#a0a8b5";
  const emoji = CATEGORY_EMOJI[r.category] ?? "🍴";
  const rating = r.review_count ? `<span class="pin-rate">★ ${r.avg_rating.toFixed(1)}</span>` : "";
  return L.divIcon({
    className: "",
    html: `<div class="pin${active ? " active" : ""}${r.location_verified ? "" : " approx"}" style="--c:${color}">
      <div class="pin-bubble"><span class="pin-emoji">${emoji}</span>${r.good_for_vip ? '<i class="pin-vip">VIP</i>' : ""}</div>
      ${rating}
    </div>`,
    iconSize: [40, 48],
    iconAnchor: [20, 44],
  });
}

function Init() {
  const map = useMap();
  useEffect(() => {
    const z = window.innerWidth <= DESKTOP ? 13 : 14;
    map.setView(offsetCenter(map, [HQ.lat - 0.011, HQ.lng + 0.006], z), z, { animate: false });
  }, [map]);
  return null;
}

function FlyTo({ target }: { target: Restaurant | null }) {
  const map = useMap();
  useEffect(() => {
    if (!target) return;
    const z = Math.max(map.getZoom(), 16);
    map.flyTo(offsetCenter(map, [target.lat, target.lng], z), z, { duration: 0.7 });
  }, [target, map]);
  return null;
}

function ClickPicker({ onPick }: { onPick?: (lat: number, lng: number) => void }) {
  useMapEvents({ click: (e) => onPick?.(e.latlng.lat, e.latlng.lng) });
  return null;
}

/** HQ가 화면 밖에 있으면 가장자리에 방향 표시 + 클릭 시 HQ로 이동. 화면 안이면 우상단 'HQ로' 버튼만 */
function HqCompass() {
  const map = useMap();
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ visible: boolean; x: number; y: number; angle: number; km: string }>({
    visible: true, x: 0, y: 0, angle: 0, km: "",
  });

  useEffect(() => {
    if (ref.current) {
      L.DomEvent.disableClickPropagation(ref.current);
      L.DomEvent.disableScrollPropagation(ref.current);
    }
  }, []);

  useEffect(() => {
    const update = () => {
      const size = map.getSize();
      const p = map.latLngToContainerPoint([HQ.lat, HQ.lng]);
      const leftInset = window.innerWidth > DESKTOP ? PANEL_W + 8 : 0;
      const inside = p.x >= leftInset + 10 && p.x <= size.x - 10 && p.y >= 10 && p.y <= size.y - 10;
      const cx = (leftInset + size.x) / 2;
      const cy = size.y / 2;
      const angle = Math.atan2(p.y - cy, p.x - cx);
      const pad = 38;
      const halfW = (size.x - leftInset) / 2 - pad;
      const halfH = size.y / 2 - pad;
      const t = Math.min(halfW / Math.abs(Math.cos(angle) || 1e-6), halfH / Math.abs(Math.sin(angle) || 1e-6));
      const c = map.getCenter();
      setState({ visible: inside, x: cx + Math.cos(angle) * t, y: cy + Math.sin(angle) * t, angle, km: formatKm(fromHq(c.lat, c.lng)) });
    };
    update();
    map.on("move zoom resize", update);
    return () => { map.off("move zoom resize", update); };
  }, [map]);

  const goHq = () => {
    const z = Math.max(map.getZoom(), 15);
    map.flyTo(offsetCenter(map, [HQ.lat, HQ.lng], z), z, { duration: 0.7 });
  };

  return (
    <div ref={ref}>
      {!state.visible && (
        <button className="hq-compass" style={{ left: state.x, top: state.y }} onClick={goHq} title="HQ로 이동">
          <svg className="hq-compass-arrow" style={{ transform: `rotate(${state.angle}rad)` }} width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 8h10M8 3.5 12.5 8 8 12.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <img src="/hana-symbol.png" alt="" />
          <span>HQ {state.km}</span>
        </button>
      )}
      <button className="hq-home" onClick={goHq} title="하나금융그룹 HQ로 이동">
        <img src="/hana-symbol.png" alt="" /> HQ
      </button>
    </div>
  );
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
    <MapContainer center={[HQ.lat, HQ.lng]} zoom={14} className={`map${picking ? " picking" : ""}`} zoomControl={false} attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://www.hotosm.org/">HOT</a>'
        url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
        subdomains="abc"
        maxZoom={19}
      />
      <Circle center={[HQ.lat, HQ.lng]} radius={RADIUS_KM * 1000}
        pathOptions={{ color: "#009178", weight: 2, opacity: 0.45, dashArray: "2 8", lineCap: "round", fillColor: "#009178", fillOpacity: 0.035 }} />
      <Circle center={[HQ.lat, HQ.lng]} radius={1000}
        pathOptions={{ color: "#009178", weight: 1, opacity: 0.35, dashArray: "2 6", fillOpacity: 0.04 }} />
      {LANDMARKS.map((l) => (
        <CircleMarker key={l.name} center={[l.lat, l.lng]} radius={3} pathOptions={{ color: "#7c8a99", weight: 0, fillOpacity: 0.7 }}>
          <Tooltip permanent direction="right" offset={[4, 0]} className="landmark-label">{l.name}</Tooltip>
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
          <Tooltip direction="top" offset={[0, -40]} className="soft-tip">{r.name}</Tooltip>
        </Marker>
      ))}
      {/* HQ는 항상 최상단에 표시 */}
      <Marker position={[HQ.lat, HQ.lng]} icon={hqIcon} zIndexOffset={5000} interactive={false} />
      {picked && <CircleMarker center={[picked.lat, picked.lng]} radius={11} pathOptions={{ color: "#ff6b6b", weight: 3, fillOpacity: 0.25 }} />}
      <Init />
      <FlyTo target={selected} />
      <HqCompass />
      {picking && <ClickPicker onPick={onPick} />}
    </MapContainer>
  );
}
