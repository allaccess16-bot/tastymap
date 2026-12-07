"use client";
import { useEffect, useRef, useState } from "react";
import { Circle, CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, Tooltip, useMap, useMapEvents } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { AREAS, HQ, LANDMARKS, RADIUS_KM, catMeta, type AreaKey } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import { illustOf } from "@/lib/illust";
import type { Restaurant } from "@/lib/types";
import { ROUTE, STOPS, timesAt, type StopId } from "@/lib/shuttle";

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

function zoneIcon(k: AreaKey, active = false) {
  const z = AREAS[k];
  return L.divIcon({
    className: "",
    html: `<div class="zone-sign${active ? " on" : ""}" style="--zc:${z.color}"><span>${z.emoji}</span>${z.label}${active ? '<i class="zone-x">✕</i>' : ""}</div>`,
    iconSize: [0, 0],
    iconAnchor: [0, 0],
  });
}

function landmarkIcon(name: string, emoji: string) {
  return L.divIcon({ className: "", html: `<div class="landmark"><span>${emoji}</span>${name}</div>`, iconSize: [0, 0], iconAnchor: [0, 0] });
}

/* 같은 모양의 아이콘은 재사용 — 매 렌더마다 새로 만들면 핀 DOM이 교체돼 깜빡이고 탭이 씹힘 */
const iconCache = new Map<string, L.DivIcon>();
function cachedIcon(html: string, size: [number, number], anchor: [number, number]) {
  let ic = iconCache.get(html);
  if (!ic) {
    if (iconCache.size > 600) iconCache.clear();
    ic = L.divIcon({ className: "", html, iconSize: size, iconAnchor: anchor });
    iconCache.set(html, ic);
  }
  return ic;
}

function pinIcon(r: Restaurant, no: number | undefined, active: boolean, hot = false) {
  const m = catMeta(r.category);
  const rating = r.review_count ? `<span class="pin-rate">★${r.avg_rating.toFixed(1)}</span>` : "";
  return cachedIcon(`<div class="pin${active ? " active" : ""}${hot ? " hot" : ""}${r.location_verified ? "" : " approx"}" style="--c:${m.color}">
      <div class="pin-bubble ${r.photo_thumb_url ? "photo" : "illust"}"><img src="${r.photo_thumb_url ?? illustOf(r)}" alt="" />${no != null ? `<i class="pin-no">${no}</i>` : ""}${r.good_for_vip ? '<i class="pin-vip">👑</i>' : ""}${hot ? '<i class="pin-hot">🔥</i>' : ""}</div>
      ${rating}
    </div>`, [44, 52], [22, 48]);
}
const zoneIcons = Object.fromEntries((Object.keys(AREAS) as AreaKey[]).map((k) => [k, zoneIcon(k)])) as Record<AreaKey, L.DivIcon>;
const zoneIconsOn = Object.fromEntries((Object.keys(AREAS) as AreaKey[]).map((k) => [k, zoneIcon(k, true)])) as Record<AreaKey, L.DivIcon>;

/** 구역을 고르면 그 원이 화면에 꽉 차게 (데스크톱은 좌측 패널 비켜서) */
function FitArea({ area }: { area: AreaKey | "" }) {
  const map = useMap();
  useEffect(() => {
    if (!area || !AREAS[area].r) return;
    const z = AREAS[area];
    const b = L.latLng(z.lat, z.lng).toBounds(z.r * 2.15);
    const t = setTimeout(() => map.flyToBounds(b, {
      paddingTopLeft: [isMobileW() ? 16 : PANEL_W + 24, isMobileW() ? 60 : 24], paddingBottomRight: [16, 24],
      duration: 0.6, easeLinearity: 0.3, maxZoom: 16,
    }), isMobileW() ? 300 : 0);
    return () => clearTimeout(t);
  }, [area, map]);
  return null;
}
const landmarkIcons = LANDMARKS.map((l) => landmarkIcon(l.name, l.emoji));

/* 셔틀 정류장: 회사 운영이라 음식점 핀과 다른 모양(남색 사각 + 버스) */
const stopIcons = Object.fromEntries((["nk", "wc"] as StopId[]).map((k) => [k, L.divIcon({
  className: "",
  html: `<div class="bus-stop"><span class="bus-ico">🚌</span><span class="bus-label"><b>셔틀</b>${STOPS[k].name}</span></div>`,
  iconSize: [34, 34], iconAnchor: [17, 17], popupAnchor: [0, -18],
})])) as Record<"nk" | "wc", L.DivIcon>;

function StopMarker({ id, focus }: { id: "nk" | "wc"; focus: { id: StopId; t: number } | null }) {
  const map = useMap();
  const ref = useRef<L.Marker>(null);
  const s = STOPS[id];
  const t = timesAt(id);
  useEffect(() => {
    if (!focus || focus.id !== id) return;
    const tm = setTimeout(() => { smoothTo(map, [s.lat, s.lng], 15); setTimeout(() => ref.current?.openPopup(), 550); }, isMobileW() ? 300 : 0);
    return () => clearTimeout(tm);
  }, [focus, id, map, s.lat, s.lng]);
  return (
    <Marker ref={ref} position={[s.lat, s.lng]} icon={stopIcons[id]} zIndexOffset={4000}>
      <Popup className="bus-pop" autoPanPadding={[40, 80]}>
        <b className="bp-title">🚌 셔틀 · {s.name}</b>
        {s.note && <small className="bp-note">{s.note}</small>}
        <div className="bp-row"><span>가는 차</span>{t.out.map((x) => <i key={x}>{x}</i>)}</div>
        <div className="bp-row"><span>오는 차</span>{t.in.map((x) => <i key={x}>{x}</i>)}</div>
        <small className="bp-note">평일 점심 · 회사 운영</small>
      </Popup>
    </Marker>
  );
}

const isTouch = () => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches;
const isMobileW = () => typeof window !== "undefined" && window.innerWidth <= DESKTOP;

/** 가까우면 부드럽게 패닝, 멀거나 줌 차이가 크면 짧게 날아가기. 이미 충분히 확대돼 있으면 줌은 유지 */
function smoothTo(map: L.Map, latlng: L.LatLngExpression, minZoom: number) {
  const cur = map.getZoom();
  const z = cur >= minZoom - 1 ? cur : minZoom;
  const dest = offsetCenter(map, latlng, z);
  const dist = map.getCenter().distanceTo(dest);
  if (z === cur && dist < 15) return;
  if (z === cur && dist < 4000) { map.panTo(dest, { animate: true, duration: 0.45, easeLinearity: 0.3 }); return; }
  map.flyTo(dest, z, { duration: dist < 3000 ? 0.5 : 0.8, easeLinearity: 0.3 });
}

/** 처음 화면의 중심 (가게 밀집 지역 — HQ 남동쪽) */
const VIEW_CENTER: [number, number] = [37.5437, 126.6328];

/**
 * 지도 위 글자 겹침 정리: HQ 표시·상단 버튼·셔틀 정류장을 우선으로 두고,
 * 그와 겹치거나 서로 겹치는 구역 이름표·랜드마크는 잠시 숨김 (확대하면 다시 보임)
 */
function Declutter() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const pad = 3;
    const hit = (a: DOMRect, b: DOMRect) => a.left - pad < b.right && b.left - pad < a.right && a.top - pad < b.bottom && b.top - pad < a.bottom;
    const run = () => {
      const fixed = [
        ...document.querySelectorAll(".top-actions > *, .map-toggle, .hq-home"),
        ...el.querySelectorAll(".hq-badge, .hq-label, .bus-stop"),
      ].map((n) => n.getBoundingClientRect()).filter((r) => r.width);
      const kept: DOMRect[] = [...fixed];
      const box = el.getBoundingClientRect();
      // 선택된 구역 이름표는 항상 보이게, 그다음 구역 이름표, 마지막 랜드마크
      const cands = [...el.querySelectorAll<HTMLElement>(".zone-sign.on"), ...el.querySelectorAll<HTMLElement>(".zone-sign:not(.on)"), ...el.querySelectorAll<HTMLElement>(".landmark")];
      for (const n of cands) {
        const r = n.getBoundingClientRect();
        const out = r.left < box.left || r.right > box.right || r.top < box.top || r.bottom > box.bottom; // 화면 가장자리에 잘린 이름표
        const hide = !n.classList.contains("on") && (out || kept.some((k) => hit(r, k)));
        n.classList.toggle("declutter-hide", hide);
        if (!hide) kept.push(r);
      }
    };
    let raf = 0;
    const later = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(run); };
    map.on("moveend zoomend resize layeradd", later);
    const t = setTimeout(run, 300);
    return () => { map.off("moveend zoomend resize layeradd", later); cancelAnimationFrame(raf); clearTimeout(t); };
  }, [map]);
  return null;
}

function Init() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const upd = () => { const z = map.getZoom(); el.classList.toggle("z-far", z < 13.5); el.classList.toggle("z-mid", z >= 13.5 && z < 14.5); };
    upd(); map.on("zoomend", upd);
    let raf = 0;
    const ro = new ResizeObserver(() => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => map.invalidateSize({ pan: false, debounceMoveend: true })); });
    ro.observe(el);
    return () => { map.off("zoomend", upd); ro.disconnect(); cancelAnimationFrame(raf); };
  }, [map]);
  useEffect(() => {
    if (window.innerWidth > DESKTOP) { map.setView(offsetCenter(map, VIEW_CENTER, 14), 14, { animate: false }); return; }
    // 모바일: 보이는 지도 높이가 기기마다 달라서, HQ 핀이 상단 버튼(지도 스타일·추천·추가) 바로 아래에 오도록 픽셀로 맞춤
    const z = 13;
    const size = map.getSize();
    const top = map.getContainer().getBoundingClientRect().top;
    const toggleBottom = (document.querySelector(".map-toggle")?.getBoundingClientRect().bottom ?? top + 120) - top;
    const target = L.point(size.x * 0.42, Math.max(toggleBottom + 66, size.y * 0.3));
    const centerPx = map.project([HQ.lat, HQ.lng], z).add(L.point(size.x / 2, size.y / 2).subtract(target));
    map.setView(map.unproject(centerPx, z), z, { animate: false });
  }, [map]);
  return null;
}

function FlyTo({ target }: { target: Restaurant | null }) {
  const map = useMap();
  const key = target ? `${target.id}|${target.lat}|${target.lng}` : "";
  useEffect(() => {
    if (!target) return;
    // 모바일은 바텀시트 높이 애니메이션(0.28s)이 끝난 뒤 이동해야 중심이 안 틀어짐
    const t = setTimeout(() => smoothTo(map, [target.lat, target.lng], 16), isMobileW() ? 300 : 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, map]);
  return null;
}

/** 검색으로 위치가 정해지면 그 지점으로 이동 (지도 클릭으로 정한 경우는 그대로) */
function FlyToPicked({ picked }: { picked: { lat: number; lng: number; src?: string } | null }) {
  const map = useMap();
  useEffect(() => {
    if (!picked || picked.src === "map") return;
    const t = setTimeout(() => smoothTo(map, [picked.lat, picked.lng], 16), isMobileW() ? 300 : 0);
    return () => clearTimeout(t);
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
    let raf = 0;
    const onMove = () => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; update(); }); };
    update();
    map.on("move zoom resize", onMove);
    return () => { map.off("move zoom resize", onMove); cancelAnimationFrame(raf); };
  }, [map]);

  const goHq = () => smoothTo(map, [HQ.lat, HQ.lng], 15);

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

/* HQ 반경 10km보다 조금 넉넉하게 — 지도가 엉뚱한 곳으로 밀려나가지 않게 */
const BOUNDS = L.latLngBounds([HQ.lat - 0.2, HQ.lng - 0.26], [HQ.lat + 0.2, HQ.lng + 0.26]);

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
  shuttleFocus?: { id: StopId; t: number } | null;
  area?: AreaKey | "";
  onArea?: (k: AreaKey) => void;
}) {
  const { restaurants, numbers, hotIds, guide, selected, onSelect, picking, picked, onPick, shuttleFocus = null, area = "", onArea } = props;
  const pickArea = (k: AreaKey) => { if (!picking) onArea?.(k); };
  // 터치 기기는 툴팁이 탭마다 남아 화면을 가려서 끔 (마우스에서만 이름 미리보기)
  const [touch, setTouch] = useState(false);
  useEffect(() => setTouch(isTouch()), []);
  return (
    <MapContainer center={[HQ.lat, HQ.lng]} zoom={14} className="map" zoomControl={false} attributionControl
      zoomSnap={0.5} zoomDelta={0.5} wheelPxPerZoomLevel={110} wheelDebounceTime={30}
      minZoom={11} maxZoom={19} maxBounds={BOUNDS} maxBoundsViscosity={0.85}
      bounceAtZoomLimits={false} inertiaDeceleration={2600} tapTolerance={18}>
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
          <Circle key={k} center={[z.lat, z.lng]} radius={z.r} interactive={!picking} className="zone-circle"
            eventHandlers={{ click: () => pickArea(k) }}
            pathOptions={{
              color: area === k ? z.color : "#ffffff", weight: area === k ? 5 : 4, opacity: 0.95,
              dashArray: area === k ? undefined : "2 9", lineCap: "round", fillColor: z.color,
              fillOpacity: area === k ? 0.32 : area ? 0.07 : 0.2,
            }} />
        );
      })}
      {(Object.keys(AREAS) as AreaKey[]).filter((k) => AREAS[k].r > 0 && k !== "hq").map((k) => {
        const z = AREAS[k];
        return <Marker key={`zs-${k}`} position={[z.lat + (z.r / 111000) * 0.92, z.lng]} icon={area === k ? zoneIconsOn[k] : zoneIcons[k]} interactive={!picking}
          eventHandlers={{ click: () => pickArea(k) }} zIndexOffset={800} />;
      })}
      {LANDMARKS.map((l, i) => (
        <Marker key={l.name} position={[l.lat, l.lng]} icon={landmarkIcons[i]} interactive={false} zIndexOffset={-600} />
      ))}
      {restaurants.map((r) => (
        <Marker
          key={r.id}
          position={[r.lat, r.lng]}
          icon={pinIcon(r, numbers[r.id], selected?.id === r.id, hotIds?.has(r.id))}
          zIndexOffset={selected?.id === r.id ? 900 : hotIds?.has(r.id) ? 300 : 0}
          eventHandlers={{ click: () => !picking && onSelect(r) }}
        >
          {!touch && <Tooltip direction="top" offset={[0, -46]} className="soft-tip">{numbers[r.id] ? `${numbers[r.id]}. ` : ""}{r.name}</Tooltip>}
        </Marker>
      ))}
      {/* 사내 셔틀 노선 */}
      <Polyline positions={ROUTE} interactive={false} pathOptions={{ color: "#ffffff", weight: 8, opacity: 0.85, lineCap: "round", lineJoin: "round" }} />
      <Polyline positions={ROUTE} interactive={false} pathOptions={{ color: "#1d3b8b", weight: 4, opacity: 0.85, dashArray: "8 7", lineCap: "round", lineJoin: "round" }} />
      <StopMarker id="nk" focus={shuttleFocus} />
      <StopMarker id="wc" focus={shuttleFocus} />
      {/* HQ는 항상 최상단에 표시 */}
      <Marker position={[HQ.lat, HQ.lng]} icon={hqIcon} zIndexOffset={5000} interactive={false} />
      {picked && <CircleMarker center={[picked.lat, picked.lng]} radius={11} pathOptions={{ color: "#ff5d5d", weight: 4, fillOpacity: 0.3 }} />}
      <Init />
      <Declutter />
      <FlyTo target={selected} />
      <FlyToPicked picked={picked} />
      <FitArea area={area} />
      <HqCompass />
      {picking && <ClickPicker onPick={onPick} />}
    </MapContainer>
  );
}
