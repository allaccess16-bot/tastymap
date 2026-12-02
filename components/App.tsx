"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isDemo, listRestaurants } from "@/lib/data";
import { AREAS, CATEGORIES, CATEGORY_COLOR, CATEGORY_EMOJI, MAKER, PRICE_LABEL, type AreaKey } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";
import Detail from "./Detail";
import AddPlace, { type Picked } from "./AddPlace";
import { Stars } from "./Stars";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map map-loading">지도 불러오는 중…</div> });

type Mode = "all" | "lunch" | "group" | "vip";
type Sort = "distance" | "rating" | "reviews";

const MODES: { key: Mode; label: string; hint: string }[] = [
  { key: "all", label: "전체", hint: "" },
  { key: "lunch", label: "🍚 점심", hint: "가격대 ₩~₩₩" },
  { key: "group", label: "🍻 회식", hint: "단체/회식 가능" },
  { key: "vip", label: "🤝 접대·VIP", hint: "VIP 추천 · 룸 · 접대 평가" },
];

export default function App() {
  const [items, setItems] = useState<Restaurant[]>([]);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "detail" | "add">("list");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [area, setArea] = useState<AreaKey | "">("");
  const [cats, setCats] = useState<string[]>([]);
  const [sort, setSort] = useState<Sort>("distance");
  const [picked, setPicked] = useState<Picked | null>(null);

  const reload = useCallback(() => listRestaurants().then(setItems).catch((e) => setError(e.message)), []);

  useEffect(() => {
    reload().then(() => {
      const id = new URLSearchParams(location.search).get("r");
      if (id) { setSelectedId(id); setView("detail"); }
    });
  }, [reload]);

  const selected = useMemo(() => items.find((r) => r.id === selectedId) ?? null, [items, selectedId]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = items.filter((r) => {
      if (kw && ![r.name, r.signature, r.address, r.category, ...(r.tags ?? [])].join(" ").toLowerCase().includes(kw)) return false;
      if (area && r.area !== area) return false;
      if (cats.length && !cats.includes(r.category)) return false;
      if (mode === "lunch" && (r.price_level ?? 2) > 2) return false;
      if (mode === "group" && !r.good_for_group) return false;
      if (mode === "vip" && !(r.good_for_vip || r.has_private_room || r.vip_votes > 0)) return false;
      return true;
    });
    const d = (r: Restaurant) => fromHq(r.lat, r.lng);
    return list.sort((a, b) =>
      sort === "rating" ? b.avg_rating - a.avg_rating || b.review_count - a.review_count
      : sort === "reviews" ? b.review_count - a.review_count || b.avg_rating - a.avg_rating
      : d(a) - d(b));
  }, [items, q, area, cats, mode, sort]);

  const select = (r: Restaurant) => {
    setSelectedId(r.id);
    setView("detail");
    history.replaceState(null, "", `?r=${encodeURIComponent(r.id)}`);
  };
  const back = () => {
    setView("list");
    setSelectedId(null);
    history.replaceState(null, "", location.pathname);
  };
  const toggleCat = (c: string) => setCats((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));

  const totalReviews = items.reduce((s, r) => s + r.review_count, 0);

  return (
    <div className="app">
      <div className="watermark" aria-label={MAKER}>{MAKER}</div>
      <div className="top-actions">
        {isDemo && <span className="demo" title="Supabase 환경변수를 설정하면 모든 사용자와 데이터가 공유됩니다">데모 모드</span>}
        <button className="primary pill" onClick={() => { setView("add"); setSelectedId(null); setPicked(null); }}>＋ 맛집 추가</button>
      </div>

      <main className="body">
        <aside className="panel">
          <header className="brand">
            <img className="brand-logo" src="/hana-logo.svg" alt="하나금융그룹" />
            <div className="brand-title">
              <h1>청라 맛집지도</h1>
              <p>청라 HQ 반경 10km · {items.length}곳 · 평가 {totalReviews}건</p>
            </div>
          </header>
          {error && <p className="err">데이터를 불러오지 못했습니다: {error}</p>}
          {view === "detail" && selected ? (
            <Detail r={selected} onBack={back} onChanged={reload} />
          ) : view === "add" ? (
            <AddPlace picked={picked} setPicked={setPicked} onCancel={() => { setView("list"); setPicked(null); }}
              onDone={async (id) => { await reload(); setSelectedId(id); setView("detail"); }} />
          ) : (
            <>
              <div className="filters">
                <input className="search" placeholder="상호, 메뉴, 태그 검색" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="modes">
                  {MODES.map((m) => (
                    <button key={m.key} className={mode === m.key ? "on" : ""} onClick={() => setMode(m.key)} title={m.hint}>{m.label}</button>
                  ))}
                </div>
                <div className="row">
                  <select value={area} onChange={(e) => setArea(e.target.value as AreaKey | "")} aria-label="권역">
                    <option value="">전체 권역</option>
                    {(Object.keys(AREAS) as AreaKey[]).map((k) => <option key={k} value={k}>{AREAS[k].label}</option>)}
                  </select>
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
                    <option value="distance">HQ 가까운 순</option>
                    <option value="rating">평점 높은 순</option>
                    <option value="reviews">리뷰 많은 순</option>
                  </select>
                </div>
                <div className="cats">
                  {CATEGORIES.map((c) => (
                    <button key={c} className={cats.includes(c) ? "on" : ""} style={{ ["--c" as any]: CATEGORY_COLOR[c] }} onClick={() => toggleCat(c)}>{CATEGORY_EMOJI[c]} {c}</button>
                  ))}
                </div>
              </div>
              <ul className="list">
                {filtered.map((r) => (
                  <li key={r.id}>
                    <button className="card" onClick={() => select(r)}>
                      <span className="avatar" style={{ ["--c" as any]: CATEGORY_COLOR[r.category] ?? "#a0a8b5" }}>{CATEGORY_EMOJI[r.category] ?? "🍴"}</span>
                      <div className="card-body">
                        <div className="li-top">
                          <strong>{r.name}</strong>
                          {r.good_for_vip && <span className="badge vip">VIP</span>}
                          {r.has_private_room && <span className="badge">룸</span>}
                          <span className="dist">{formatKm(fromHq(r.lat, r.lng))}</span>
                        </div>
                        <div className="li-mid">
                          <Stars value={r.avg_rating} />
                          <span className="li-score">{r.review_count ? `${r.avg_rating.toFixed(1)} (${r.review_count})` : "아직 평가 없음"}</span>
                        </div>
                        <div className="li-sig">
                          {r.category}{r.price_level ? ` · ${PRICE_LABEL[r.price_level].split(" ")[0]}` : ""}{r.signature ? ` · ${r.signature}` : ""}
                        </div>
                      </div>
                    </button>
                  </li>
                ))}
                {filtered.length === 0 && <li className="empty">조건에 맞는 맛집이 없습니다. 직접 추가해 주세요!</li>}
              </ul>
            </>
          )}
        </aside>
        <section className="map-wrap">
          <MapView
            restaurants={filtered.some((r) => r.id === selected?.id) || !selected ? filtered : [...filtered, selected]}
            selected={view === "detail" ? selected : null}
            onSelect={select}
            picking={view === "add"}
            picked={picked}
            onPick={(lat, lng) => setPicked({ lat, lng, src: "map" })}
          />
          {view === "add" && <div className="map-banner">지도를 클릭해 위치를 지정하세요</div>}
        </section>
      </main>
    </div>
  );
}
