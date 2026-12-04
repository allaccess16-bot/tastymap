"use client";
import { useEffect, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AREAS, HQ, LANDMARKS, RADIUS_KM, catMeta, type AreaKey } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import { illustOf } from "@/lib/illust";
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
  html: `<div class="hq-marker"><div class="hq-pulse"></div><div class="hq-flag">🚩</div><div class="hq-badge"><img src="/hana-symbol.png" alt="" /></div><div class="hq-label"><b>START</b>하나금융그룹 청라 HQ</div></div>`,
  iconSize: [64, 64],
  iconAnchor: [32, 32],
});

function zoneIcon(k: AreaKey) {
  const z = AREAS[k];
  return L.divIcon({
    className: "",
    html: `<div class="zone-sign" style="--zc:${z.color}"><span>${z.emoji}</span>${z.label}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function landmarkIcon(name: string, emoji: string) {
  return L.divIcon({ className: "", html: `<div class="landmark"><span>${emoji}</span>${name}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] });
}

function pinIcon(r: Restaurant, no: number | undefined, active: boolean, hot = false) {
  const m = catMeta(r.category);
  const rating = r.review_count ? `<span class="pin-rate">★${r.avg_rating.toFixed(1)}</span>` : "";
  return L.divIcon({
    className: "",
    html: `<div class="pin${active ? " active" : ""}${hot ? " hot" : ""}${r.location_verified ? "" : " approx"}" style="--c:${m.color}">
      <div class="pin-bubble ${r.photo_thumb_url ? "photo" : "illust"}"><img src="${r.photo_thumb_url ?? illustOf(r)}" alt="" />${no != null ? `<i class="pin-no">${no}</i>` : ""}${r.good_for_vip ? '<i class="pin-vip">👑</i>' : ""}${hot ? '<i class="pin-hot">🔥</i>' : ""}</div>
      ${rating}
    </div>`,
    iconSize: [44, 52],
    iconAnchor: [22, 48],
  });
}

function Init() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const upd = () => { const z = map.getZoom(); el.classList.toggle("z-far", z <= 13); el.classList.toggle("z-mid", z === 14); };
    upd(); map.on("zoomend", upd);
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    return () => { map.off("zoomend", upd); ro.disconnect(); };
  }, [map]);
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

/** 검색으로 위치가 정해지면 그 지점으로 이동 (지도 클릭으로 정한 경우는 그대로) */
function FlyToPicked({ picked }: { picked: { lat: number; lng: number; src?: string } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!picked || picked.src === "map") return;
    const z = Math.max(map.getZoom(), 16);
    map.flyTo(offsetCenter(map, [picked.lat, picked.lng], z), z, { duration: 0.7 });
  }, [picked, map]);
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
      const top = window.innerWidth > DESKTOP ? 140 : 150; // 우상단 버튼 영역 회피
      const bottom = 70;
      const inside = p.x >= leftInset + 10 && p.x <= size.x - 10 && p.y >= 10 && p.y <= size.y - 10;
      const cx = (leftInset + size.x) / 2;
      const cy = (top + size.y - bottom) / 2;
      const angle = Math.atan2(p.y - cy, p.x - cx);
      const pad = 70;
      const halfW = (size.x - leftInset) / 2 - pad;
      const halfH = (size.y - top - bottom) / 2;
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
  numbers: Record<string, number>;
  hotIds?: Map<string, unknown>;
  guide: boolean;
  selected: Restaurant | null;
  onSelect: (r: Restaurant) => void;
  picking: boolean;
  picked: { lat: number; lng: number; src?: string } | null;
  onPick: (lat: number, lng: number) => void;
}) {
  const { restaurants, numbers, hotIds, guide, selected, onSelect, picking, picked, onPick } = props;
  return (
    <MapContainer center={[HQ.lat, HQ.lng]} zoom={14} className="map" zoomControl={false} attributionControl>
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> · <a href="https://www.hotosm.org/">HOT</a>'
        url="https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png"
        subdomains="abc"
        maxZoom={19}
      />
      <Circle center={[HQ.lat, HQ.lng]} radius={RADIUS_KM * 1000}
        pathOptions={{ color: "#3d2c29", weight: 2.5, opacity: 0.35, dashArray: "1 10", lineCap: "round", fillOpacity: 0 }} />
      {guide && (Object.keys(AREAS) as AreaKey[]).filter((k) => AREAS[k].r > 0).map((k) => {
        const z = AREAS[k];
        return (
          <Circle key={k} center={[z.lat, z.lng]} radius={z.r} interactive={false}
            pathOptions={{ color: "#ffffff", weight: 4, opacity: 0.9, dashArray: "2 9", lineCap: "round", fillColor: z.color, fillOpacity: 0.2 }} />
        );
      })}
      {(Object.keys(AREAS) as AreaKey[]).filter((k) => AREAS[k].r > 0 && k !== "hq").map((k) => {
        const z = AREAS[k];
        return <Marker key={`zs-${k}`} position={[z.lat + (z.r / 111000) * 0.92, z.lng]} icon={zoneIcon(k)} interactive={false} zIndexOffset={-500} />;
      })}
      {LANDMARKS.map((l) => (
        <Marker key={l.name} position={[l.lat, l.lng]} icon={landmarkIcon(l.name, l.emoji)} interactive={false} zIndexOffset={-600} />
      ))}
      {restaurants.map((r) => (
        <Marker
          key={r.id}
          position={[r.lat, r.lng]}
          icon={pinIcon(r, numbers[r.id], selected?.id === r.id, hotIds?.has(r.id))}
          zIndexOffset={selected?.id === r.id ? 900 : hotIds?.has(r.id) ? 300 : 0}
          eventHandlers={{ click: () => !picking && onSelect(r) }}
        >
          <Tooltip direction="top" offset={[0, -46]} className="soft-tip">{numbers[r.id] ? `${numbers[r.id]}. ` : ""}{r.name}</Tooltip>
        </Marker>
      ))}
      {/* HQ는 항상 최상단에 표시 */}
      <Marker position={[HQ.lat, HQ.lng]} icon={hqIcon} zIndexOffset={5000} interactive={false} />
      {picked && <CircleMarker center={[picked.lat, picked.lng]} radius={11} pathOptions={{ color: "#ff5d5d", weight: 4, fillOpacity: 0.3 }} />}
      <Init />
      <FlyTo target={selected} />
      <FlyToPicked picked={picked} />
      <HqCompass />
      {picking && <ClickPicker onPick={onPick} />}
    </MapContainer>
  );
}
