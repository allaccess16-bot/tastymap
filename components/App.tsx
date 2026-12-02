"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useState } from "react";
import { isDemo, listRestaurants } from "@/lib/data";
import { AREAS, CATEGORIES, MAKER, PRICES, catMeta, priceOf, type AreaKey } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";
import Detail from "./Detail";
import AddPlace, { type Picked } from "./AddPlace";
import Recommend from "./Recommend";
import { Score, Stars } from "./Stars";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map map-loading">가이드맵 펼치는 중… 🗺️</div> });

type Mode = "all" | "lunch" | "dinner" | "group" | "vip";
type Sort = "no" | "distance" | "rating" | "reviews";

const MODES: { key: Mode; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "lunch", label: "☀️ 점심" },
  { key: "dinner", label: "🌙 저녁" },
  { key: "group", label: "👥 회식" },
  { key: "vip", label: "👑 접대" },
];

const ZONE_ORDER: AreaKey[] = ["hq", "costco", "jsj", "lake", "canal", "east", "geomam", "ruwon", "etc"];

export default function App() {
  const [items, setItems] = useState<Restaurant[]>([]);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "detail" | "add">("list");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [area, setArea] = useState<AreaKey | "">("");
  const [cats, setCats] = useState<string[]>([]);
  const [prices, setPrices] = useState<number[]>([]);
  const [sort, setSort] = useState<Sort>("no");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [guide, setGuide] = useState(true);
  const [showRec, setShowRec] = useState(false);

  const reload = useCallback(() => listRestaurants().then(setItems).catch((e) => setError(e.message)), []);

  useEffect(() => {
    reload().then(() => {
      const id = new URLSearchParams(location.search).get("r");
      if (id) { setSelectedId(id); setView("detail"); }
    });
  }, [reload]);

  /** 가이드맵 번호: 존 순서 → HQ 거리 순으로 고정 번호 부여 */
  const numbers = useMemo(() => {
    const sorted = [...items].sort((a, b) =>
      ZONE_ORDER.indexOf(a.area as AreaKey) - ZONE_ORDER.indexOf(b.area as AreaKey) ||
      fromHq(a.lat, a.lng) - fromHq(b.lat, b.lng) || a.name.localeCompare(b.name));
    return Object.fromEntries(sorted.map((r, i) => [r.id, i + 1])) as Record<string, number>;
  }, [items]);

  const selected = useMemo(() => items.find((r) => r.id === selectedId) ?? null, [items, selectedId]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = items.filter((r) => {
      if (kw && ![r.name, r.signature, r.address, r.category, r.subcategory, ...(r.tags ?? [])].join(" ").toLowerCase().includes(kw)) return false;
      if (area && r.area !== area) return false;
      if (cats.length && !cats.includes(r.category)) return false;
      if (prices.length && !prices.includes(r.price_level ?? 0)) return false;
      const meals = r.meal_times ?? ["lunch", "dinner"];
      if (mode === "lunch" && !meals.includes("lunch")) return false;
      if (mode === "dinner" && !meals.includes("dinner")) return false;
      if (mode === "group" && !r.good_for_group) return false;
      if (mode === "vip" && !(r.good_for_vip || r.has_private_room || r.vip_votes > 0)) return false;
      return true;
    });
    const d = (r: Restaurant) => fromHq(r.lat, r.lng);
    return list.sort((a, b) =>
      sort === "rating" ? b.avg_rating - a.avg_rating || b.review_count - a.review_count
      : sort === "reviews" ? b.review_count - a.review_count || b.avg_rating - a.avg_rating
      : sort === "distance" ? d(a) - d(b)
      : numbers[a.id] - numbers[b.id]);
  }, [items, q, area, cats, prices, mode, sort, numbers]);

  const select = (r: Restaurant) => {
    setSelectedId(r.id);
    setView("detail");
    setShowRec(false);
    history.replaceState(null, "", `?r=${encodeURIComponent(r.id)}`);
  };
  const back = () => {
    setView("list");
    setSelectedId(null);
    history.replaceState(null, "", location.pathname);
  };
  const toggle = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>) => (v: T) =>
    set((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]));
  const toggleCat = toggle(setCats);
  const togglePrice = toggle(setPrices);
  const resetFilters = () => { setQ(""); setMode("all"); setArea(""); setCats([]); setPrices([]); };
  const filtering = q || mode !== "all" || area || cats.length || prices.length;

  const totalReviews = items.reduce((s, r) => s + r.review_count, 0);

  return (
    <div className="app">
      <div className="watermark" aria-label={MAKER}>{MAKER}</div>
      <div className="top-actions">
        {isDemo && <span className="demo" title="Supabase 환경변수를 설정하면 모든 사용자와 데이터가 공유됩니다">데모 모드</span>}
        <button className="btn-sun" onClick={() => setShowRec(true)}>🎰 오늘 뭐 먹지?</button>
        <button className="btn-candy" onClick={() => { setView("add"); setSelectedId(null); setPicked(null); }}>＋ 맛집 추가</button>
      </div>
      <div className="map-toggle" role="group" aria-label="지도 스타일">
        <button className={guide ? "on" : ""} onClick={() => setGuide(true)}>🎡 가이드맵</button>
        <button className={!guide ? "on" : ""} onClick={() => setGuide(false)}>🗺️ 상세지도</button>
      </div>

      <main className="body">
        <aside className="panel">
          <header className="brand">
            <div className="brand-ribbon">
              <img className="brand-logo" src="/hana-logo-white.svg" alt="하나금융그룹" />
            </div>
            <div className="brand-title">
              <h1>청라 맛집 <span>가이드맵</span></h1>
              <p>🚩 HQ에서 출발! 반경 10km · {items.length}곳 · 리뷰 {totalReviews}개</p>
            </div>
          </header>
          {error && <p className="err pad">데이터를 불러오지 못했습니다: {error}</p>}

          {view === "detail" && selected ? (
            <Detail r={selected} no={numbers[selected.id]} onBack={back} onChanged={reload} />
          ) : view === "add" ? (
            <AddPlace picked={picked} setPicked={setPicked} onCancel={() => { setView("list"); setPicked(null); }}
              onDone={async (id) => { await reload(); setSelectedId(id); setView("detail"); }} />
          ) : (
            <>
              <button className="rec-cta" onClick={() => setShowRec(true)}>
                <span className="rec-cta-emoji">🎰</span>
                <span><b>오늘 점심·저녁 뭐 먹지?</b><small>조건만 고르면 뽑기로 골라드려요</small></span>
                <span className="rec-cta-go">GO</span>
              </button>

              <div className="filters">
                <input className="search" placeholder="상호, 메뉴, 태그 검색" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="modes">
                  {MODES.map((m) => (
                    <button key={m.key} className={mode === m.key ? "on" : ""} onClick={() => setMode(m.key)}>{m.label}</button>
                  ))}
                </div>
                <div className="filter-label">음식 종류</div>
                <div className="cats">
                  {CATEGORIES.map((c) => (
                    <button key={c} className={cats.includes(c) ? "on" : ""} style={{ ["--c" as any]: catMeta(c).color }} onClick={() => toggleCat(c)} title={catMeta(c).hint}>
                      {catMeta(c).emoji} {c}
                    </button>
                  ))}
                </div>
                <div className="filter-label">금액대 <span className="muted">(1인)</span></div>
                <div className="prices">
                  {PRICES.map((p) => (
                    <button key={p.level} className={prices.includes(p.level) ? "on" : ""} onClick={() => togglePrice(p.level)}>
                      <b>{p.label}</b><small>{p.range}</small>
                    </button>
                  ))}
                </div>
                <div className="row">
                  <select value={area} onChange={(e) => setArea(e.target.value as AreaKey | "")} aria-label="존">
                    <option value="">🗺️ 전체 존</option>
                    {ZONE_ORDER.filter((k) => k !== "etc").map((k) => <option key={k} value={k}>{AREAS[k].emoji} {AREAS[k].label}</option>)}
                  </select>
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
                    <option value="no">가이드 번호순</option>
                    <option value="distance">HQ 가까운 순</option>
                    <option value="rating">별점 높은 순</option>
                    <option value="reviews">리뷰 많은 순</option>
                  </select>
                </div>
                <div className="result-line">
                  <span><b>{filtered.length}</b>곳</span>
                  {filtering ? <button className="link" onClick={resetFilters}>필터 초기화</button> : null}
                </div>
              </div>

              <ul className="list">
                {filtered.map((r) => {
                  const m = catMeta(r.category);
                  const p = priceOf(r.price_level);
                  return (
                    <li key={r.id}>
                      <button className="card" onClick={() => select(r)} style={{ ["--c" as any]: m.color }}>
                        <span className="avatar">{m.emoji}<i>{numbers[r.id]}</i></span>
                        <div className="card-body">
                          <div className="li-top">
                            <strong>{r.name}</strong>
                            {r.good_for_vip && <span className="badge vip">👑</span>}
                          </div>
                          <div className="li-mid">
                            <Stars value={r.avg_rating} size={11} />
                            <span className="li-score">{r.review_count ? `${r.avg_rating.toFixed(1)} (${r.review_count})` : "리뷰 없음"}</span>
                          </div>
                          <div className="li-sig">
                            <span className="chip mini">{r.category}</span>
                            {p && <span className="chip mini price">{p.label}</span>}
                            <span className="muted">{r.subcategory ?? r.signature ?? ""}</span>
                          </div>
                        </div>
                        <div className="card-side">
                          <Score r={r} />
                          <span className="dist">{formatKm(fromHq(r.lat, r.lng))}</span>
                        </div>
                      </button>
                    </li>
                  );
                })}
                {filtered.length === 0 && <li className="empty">조건에 맞는 맛집이 없어요. 직접 추가해 주세요! 🙌</li>}
              </ul>
            </>
          )}
        </aside>
        <section className={`map-wrap ${guide ? "guide" : "plain"}${view === "add" ? " picking" : ""}`}>
          <MapView
            restaurants={filtered.some((r) => r.id === selected?.id) || !selected ? filtered : [...filtered, selected]}
            numbers={numbers}
            guide={guide}
            selected={view === "detail" ? selected : null}
            onSelect={select}
            picking={view === "add"}
            picked={picked}
            onPick={(lat, lng) => setPicked({ lat, lng, src: "map" })}
          />
          {view === "add" && <div className="map-banner">📍 지도를 클릭해 위치를 지정하세요</div>}
        </section>
      </main>

      {showRec && <Recommend items={items} onClose={() => setShowRec(false)} onOpen={select} />}
    </div>
  );
}
