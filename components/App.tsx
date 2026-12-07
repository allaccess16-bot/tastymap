"use client";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { adminListPending, adminRecomputeDrive, getAdminPass, isDemo, listHot, listRestaurants } from "@/lib/data";
import { computeHot, type HotStat } from "@/lib/hot";
import Criteria from "./Criteria";
import ShuttleCard from "./Shuttle";
import { shuttleWalk, type StopId } from "@/lib/shuttle";
import { ratingScore } from "@/lib/rating";
import { AREAS, CATEGORIES, MAKER, PRICES, catMeta, priceOf, type AreaKey } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";
import Detail from "./Detail";
import AddPlace, { type Picked } from "./AddPlace";
import EditPlace from "./EditPlace";
import Recommend from "./Recommend";
import AdminModal from "./Admin";
import KakaoBulk from "./KakaoBulk";
import MenuBulk from "./MenuBulk";
import StatsModal from "./Stats";
import { track } from "@/lib/track";
import { illustOf } from "@/lib/illust";
import Pending from "./Pending";
import ShareModal from "./ShareModal";
import type { ShareTarget } from "@/lib/share";
import { Score } from "./Stars";

const MapView = dynamic(() => import("./MapView"), { ssr: false, loading: () => <div className="map map-loading">지도를 불러오는 중…</div> });

type Mode = "all" | "lunch" | "shuttle" | "dinner" | "group" | "vip";
type Sort = "no" | "hot" | "drive" | "rating" | "reviews";

const MODES: { key: Mode; label: string }[] = [
  { key: "all", label: "전체" },
  { key: "lunch", label: "점심" },
  { key: "shuttle", label: "🚌 셔틀" },
  { key: "dinner", label: "저녁" },
  { key: "group", label: "회식" },
  { key: "vip", label: "접대" },
];

const ZONE_ORDER: AreaKey[] = ["hq", "costco", "jsj", "lake", "canal", "east", "geomam", "ruwon", "etc"];

export const driveOf = (r: Restaurant) => r.drive_min ?? Math.ceil(fromHq(r.lat, r.lng) * 3 + 5); // 미계산 시 정렬용 근사

export default function App() {
  const [items, setItems] = useState<Restaurant[]>([]);
  const [error, setError] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "detail" | "add" | "edit">("list");
  const [q, setQ] = useState("");
  const [mode, setMode] = useState<Mode>("all");
  const [area, setArea] = useState<AreaKey | "">("");
  const [cats, setCats] = useState<string[]>([]);
  const [prices, setPrices] = useState<number[]>([]);
  const [sort, setSort] = useState<Sort>("no");
  const [showFilters, setShowFilters] = useState(false);
  const [picked, setPicked] = useState<Picked | null>(null);
  const [guide, setGuide] = useState(true);
  const [showRec, setShowRec] = useState(false);
  const [showAdmin, setShowAdmin] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showKakao, setShowKakao] = useState(false);
  const [showMenus, setShowMenus] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [criteria, setCriteria] = useState<{ tab: "rules" | "sources"; q?: string } | null>(null);
  const [hotStats, setHotStats] = useState<HotStat[]>([]);
  const [shuttleFocus, setShuttleFocus] = useState<{ id: StopId; t: number } | null>(null);
  useEffect(() => { listHot().then(setHotStats); }, []);
  const [showPending, setShowPending] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);
  const refreshPending = useCallback(() => { adminListPending().then((l) => setPendingCount(l.length)).catch(() => setPendingCount(0)); }, []);
  useEffect(() => { if (isAdmin) refreshPending(); else setPendingCount(0); }, [isAdmin, refreshPending]);
  const [share, setShare] = useState<ShareTarget | null>(null);
  /* 모바일 바텀시트: peek(지도 크게) · half · full(목록 크게) */
  const [snap, setSnap] = useState<"peek" | "half" | "full">("half");
  const panelRef = useRef<HTMLElement>(null);
  const drag = useRef<{ y: number; top: number; moved: boolean; vy: number; ly: number; lt: number } | null>(null);
  const listScroll = useRef(0);
  const autoScrolling = useRef(0); // 코드로 스크롤할 때는 시트 자동 확장 안 함
  const listSnap = useRef<"peek" | "half" | "full" | null>(null);
  const isMobile = () => typeof window !== "undefined" && window.innerWidth <= 820;

  const snapTops = () => {
    const h = window.innerHeight;
    return { full: 64, half: Math.round(h * 0.46), peek: h - 150 };
  };
  const onGripDown = (e: React.PointerEvent) => {
    if (!isMobile() || !panelRef.current) return;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    drag.current = { y: e.clientY, top: panelRef.current.getBoundingClientRect().top, moved: false, vy: 0, ly: e.clientY, lt: e.timeStamp };
    panelRef.current.classList.add("dragging");
  };
  const onGripMove = (e: React.PointerEvent) => {
    const d = drag.current; const el = panelRef.current;
    if (!d || !el) return;
    const dy = e.clientY - d.y;
    if (Math.abs(dy) > 4) d.moved = true;
    const dt = e.timeStamp - d.lt;
    if (dt > 0) { d.vy = 0.7 * ((e.clientY - d.ly) / dt) + 0.3 * d.vy; d.ly = e.clientY; d.lt = e.timeStamp; }
    const t = snapTops();
    const raw = d.top + dy;
    // 끝에서는 고무줄처럼 살짝만 늘어나게
    const top = raw < t.full ? t.full - (t.full - raw) * 0.25 : raw > t.peek ? t.peek + (raw - t.peek) * 0.25 : raw;
    el.style.top = `${top}px`;
  };
  const onGripUp = (e: React.PointerEvent) => {
    const d = drag.current; const el = panelRef.current;
    drag.current = null;
    if (!d || !el) return;
    el.classList.remove("dragging");
    el.style.top = "";
    const t = snapTops();
    if (!d.moved) { setSnap((s) => (s === "full" ? "half" : s === "half" ? "full" : "half")); return; }
    const top = d.top + (e.clientY - d.y);
    const order = (["full", "half", "peek"] as const);
    // 빠르게 튕기면(플릭) 그 방향의 다음 단계로, 아니면 가장 가까운 단계로
    if (Math.abs(d.vy) > 0.45 && e.timeStamp - d.lt < 120) {
      const cur = order.reduce((best, k) => (Math.abs(t[k] - d.top) < Math.abs(t[best] - d.top) ? k : best), "half" as (typeof order)[number]);
      const i = order.indexOf(cur) + (d.vy > 0 ? 1 : -1);
      setSnap(order[Math.max(0, Math.min(2, i))]);
      return;
    }
    setSnap(order.reduce((best, k) => (Math.abs(t[k] - top) < Math.abs(t[best] - top) ? k : best), "half" as (typeof order)[number]));
  };
  const onPanelScroll = (e: React.UIEvent<HTMLElement>) => {
    if (Date.now() < autoScrolling.current) return;
    if (isMobile() && snap !== "full" && (view === "list" || view === "detail") && e.currentTarget.scrollTop > 30) setSnap("full");
  };
  const [installPrompt, setInstallPrompt] = useState<any>(null);

  useEffect(() => {
    const h = (e: Event) => { e.preventDefault(); setInstallPrompt(e); };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);

  const reload = useCallback(() => listRestaurants().then(setItems).catch((e) => setError(e.message)), []);

  useEffect(() => {
    setIsAdmin(!!getAdminPass());
    track("view");
    reload().then(() => {
      const id = new URLSearchParams(location.search).get("r");
      if (id) { setSelectedId(id); setView("detail"); }
    });
  }, [reload]);

  const numbers = useMemo(() => {
    const sorted = [...items].sort((a, b) =>
      ZONE_ORDER.indexOf(a.area as AreaKey) - ZONE_ORDER.indexOf(b.area as AreaKey) ||
      fromHq(a.lat, a.lng) - fromHq(b.lat, b.lng) || a.name.localeCompare(b.name));
    return Object.fromEntries(sorted.map((r, i) => [r.id, i + 1])) as Record<string, number>;
  }, [items]);

  const selected = useMemo(() => items.find((r) => r.id === selectedId) ?? null, [items, selectedId]);
  const hot = useMemo(() => computeHot(items, hotStats), [items, hotStats]);
  const hotList = useMemo(() => items.filter((r) => hot.has(r.id)).sort((a, b) => hot.get(a.id)!.rank - hot.get(b.id)!.rank), [items, hot]);

  const filtered = useMemo(() => {
    const kw = q.trim().toLowerCase();
    const list = items.filter((r) => {
      if (kw && ![r.name, r.signature, r.address, r.address_detail, r.jibun_address, r.category, r.subcategory, r.description, ...(r.tags ?? [])].join(" ").toLowerCase().includes(kw)) return false;
      if (area && r.area !== area) return false;
      if (cats.length && !cats.includes(r.category)) return false;
      if (prices.length && !prices.includes(r.price_level ?? 0)) return false;
      const meals = r.meal_times ?? ["lunch", "dinner"];
      if (mode === "lunch" && !meals.includes("lunch")) return false;
      if (mode === "dinner" && !meals.includes("dinner")) return false;
      if (mode === "group" && !r.good_for_group) return false;
      if (mode === "shuttle" && !shuttleWalk(r.lat, r.lng)) return false;
      if (mode === "vip" && !(r.good_for_vip || r.has_private_room || r.vip_votes > 0)) return false;
      return true;
    });
    return list.sort((a, b) =>
      sort === "rating" ? ratingScore(b) - ratingScore(a) || b.review_count - a.review_count
      : sort === "reviews" ? b.review_count - a.review_count || b.avg_rating - a.avg_rating
      : sort === "drive" ? driveOf(a) - driveOf(b) || fromHq(a.lat, a.lng) - fromHq(b.lat, b.lng)
      : sort === "hot" ? (hot.get(b.id)?.score ?? 0) - (hot.get(a.id)?.score ?? 0) || (b.kakao_rating ?? 0) - (a.kakao_rating ?? 0)
      : numbers[a.id] - numbers[b.id]);
  }, [items, q, area, cats, prices, mode, sort, numbers, hot]);

  const select = (r: Restaurant) => {
    if (view === "list") { listScroll.current = panelRef.current?.scrollTop ?? 0; listSnap.current = snap; }
    track("place", r.id);
    setSelectedId(r.id);
    setView("detail");
    setShowRec(false);
    if (isMobile()) setSnap("half");
    // 상세는 히스토리에 쌓아서 휴대폰 '뒤로'가 사이트를 나가지 않고 목록으로 돌아가게
    const url = `?r=${encodeURIComponent(r.id)}`;
    if (history.state?.tm) history.replaceState({ tm: 1 }, "", url); else history.pushState({ tm: 1 }, "", url);
    document.querySelector(".panel")?.scrollTo({ top: 0 });
  };
  /** 목록 화면으로 (히스토리는 건드리지 않음) */
  const showList = () => {
    setView("list");
    setSelectedId(null);
    // 상세 보기 전 목록 위치·시트 높이로 복귀
    if (isMobile() && listSnap.current) setSnap(listSnap.current);
    autoScrolling.current = Date.now() + 400;
    requestAnimationFrame(() => panelRef.current?.scrollTo({ top: listScroll.current }));
  };
  const back = () => {
    if (history.state?.tm) { history.back(); return; } // popstate 에서 목록으로
    history.replaceState(null, "", location.pathname);
    showList();
  };
  // 휴대폰·브라우저 '뒤로/앞으로' 버튼
  const viewRef = useRef(view); viewRef.current = view;
  const showListRef = useRef(showList); showListRef.current = showList;
  useEffect(() => {
    const onPop = () => {
      const id = new URLSearchParams(location.search).get("r");
      if (id) { setSelectedId(id); setView("detail"); }
      else if (viewRef.current === "detail" || viewRef.current === "edit") showListRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const toggle = <T,>(set: React.Dispatch<React.SetStateAction<T[]>>) => (v: T) =>
    set((xs) => (xs.includes(v) ? xs.filter((x) => x !== v) : [...xs, v]));
  const toggleCat = toggle(setCats);
  const togglePrice = toggle(setPrices);
  /** 지도에서 구역(원) 누르기 → 그 구역 가게만. 같은 구역 다시 누르면 해제 */
  const pickArea = (k: AreaKey) => {
    const next = area === k ? "" : k;
    setArea(next);
    if (view !== "list") { setView("list"); setSelectedId(null); if (history.state?.tm || location.search) history.replaceState(null, "", location.pathname); }
    if (next) {
      if (isMobile()) setSnap("half");
      requestAnimationFrame(() => {
        const el = document.querySelector(".area-banner");
        if (el && panelRef.current) { autoScrolling.current = Date.now() + 900; panelRef.current.scrollTo({ top: (el as HTMLElement).offsetTop - 70, behavior: "smooth" }); }
      });
    }
  };
  const resetFilters = () => { setQ(""); setMode("all"); setArea(""); setCats([]); setPrices([]); };
  const extraFilters = (area ? 1 : 0) + cats.length + prices.length;
  const filtering = !!q || mode !== "all" || extraFilters > 0;
  const totalReviews = items.reduce((s, r) => s + r.review_count, 0);

  return (
    <div className={`app sheet-${snap}`}>
      <div className="watermark" aria-label={MAKER}>{MAKER}</div>
      <div className="top-actions">
        {isDemo && <span className="demo" title="Supabase 환경변수를 설정하면 데이터가 공유됩니다">데모</span>}
        {isAdmin && <button className="admin-chip" onClick={() => setShowAdmin(true)}>🔐 관리자{pendingCount > 0 && <span className="count-badge">{pendingCount}</span>}</button>}
        <button className="btn icon-btn" onClick={() => setShare({ kind: "app" })} aria-label="친구에게 공유" title="친구에게 공유">📤</button>
        <button className="btn sun" onClick={() => setShowRec(true)}>🎰 <span className="hide-xs">오늘 </span>뭐 먹지?</button>
        <button className="btn accent" onClick={() => { setView("add"); setSelectedId(null); setPicked(null); if (isMobile()) setSnap("half"); panelRef.current?.scrollTo({ top: 0 }); }}>＋ <span className="hide-xs">맛집 </span>추가</button>
      </div>
      <div className="map-toggle" role="group" aria-label="지도 스타일">
        <button className={guide ? "on" : ""} onClick={() => setGuide(true)}>가이드맵</button>
        <button className={!guide ? "on" : ""} onClick={() => setGuide(false)}>상세지도</button>
      </div>

      <main className="body">
        <aside ref={panelRef} className={`panel${view === "list" ? "" : " sub"}`} onScroll={onPanelScroll}>
          <div className="sheet-grip" onPointerDown={onGripDown} onPointerMove={onGripMove} onPointerUp={onGripUp} onPointerCancel={onGripUp}
            role="button" aria-label={snap === "full" ? "목록 줄이기" : "목록 크게 보기"}><span /></div>
          <header className="brand">
            <img className="brand-logo" src="/hana-logo.svg" alt="하나금융그룹" />
            <h1>청라 맛집 <span>가이드맵</span></h1>
            <p>HQ 반경 10km · {items.length}곳 · 리뷰 {totalReviews}개 · <button className="criteria-link" onClick={() => setCriteria({ tab: "rules" })}>ⓘ 선정 기준·출처</button></p>
          </header>
          {error && <p className="err pad">데이터를 불러오지 못했습니다: {error}</p>}

          {view === "detail" && selected ? (
            <Detail r={selected} no={numbers[selected.id]} isAdmin={isAdmin} onShowStop={(id) => { setShuttleFocus({ id, t: Date.now() }); if (isMobile()) setSnap("half"); }} onBack={back} onChanged={reload} onEdit={() => setView("edit")}
              onShare={() => setShare({ kind: "place", r: selected })}
              hot={hot.get(selected.id) ?? null} onSources={() => setCriteria({ tab: "sources", q: selected.name })} />
          ) : view === "edit" && selected && isAdmin ? (
            <EditPlace r={selected} onCancel={() => setView("detail")}
              onSaved={async () => { await reload(); setView("detail"); }}
              onDeleted={async () => { await reload(); back(); }} />
          ) : view === "add" ? (
            <AddPlace picked={picked} setPicked={setPicked} existingNames={items.map((r) => r.name)} isAdmin={isAdmin}
              onPickOnMap={isMobile() ? () => setSnap("peek") : undefined} onCancel={() => { setView("list"); setPicked(null); }}
              onDone={async (id) => {
                if (isAdmin) await adminRecomputeDrive("ids", { ids: [id] }).catch(() => {}); // 관리자 등록 → 점심 차량 시간 바로 계산
                await reload(); setSelectedId(id); setView("detail");
              }} />
          ) : (
            <>
              <button className="rec-cta" onClick={() => setShowRec(true)}>
                <span className="rec-cta-emoji">🎰</span>
                <span className="rec-cta-text"><b>오늘 점심·저녁 뭐 먹지?</b><small>예산·자리만 고르면 골라드려요</small></span>
                <span className="rec-cta-go">추천받기</span>
              </button>

              <ShuttleCard onShowStop={(id) => { setShuttleFocus({ id, t: Date.now() }); if (isMobile()) setSnap("half"); }} />

              {hotList.length > 0 && (
                <section className="hot-strip">
                  <div className="hot-head"><b>🔥 지금 뜨는 곳</b><button className="link small" onClick={() => setCriteria({ tab: "rules" })}>기준 보기</button></div>
                  <div className="hot-scroll">
                    {hotList.map((r) => {
                      const h = hot.get(r.id)!;
                      return (
                        <button key={r.id} className="hot-card" onClick={() => select(r)} style={{ ["--c" as any]: catMeta(r.category).color }}>
                          <span className="hot-rank">{h.rank}</span>
                          <span className={`hot-img${r.photo_thumb_url ? " photo" : ""}`}><img src={r.photo_thumb_url ?? illustOf(r)} alt="" loading="lazy" /></span>
                          <b>{r.name}</b>
                          <small>{h.reasons[0] ?? "인기"}</small>
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              <div className="filters">
                <input className="search" type="search" placeholder="상호, 메뉴, 태그 검색" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="seg5" role="tablist">
                  {MODES.map((m) => (
                    <button key={m.key} role="tab" aria-selected={mode === m.key} className={mode === m.key ? "on" : ""} onClick={() => setMode(m.key)}>{m.label}</button>
                  ))}
                </div>
                <div className="filter-bar">
                  <button className={`filter-toggle${showFilters ? " open" : ""}`} onClick={() => setShowFilters((v) => !v)}>
                    상세 필터{extraFilters ? <b>{extraFilters}</b> : null}<span className="caret">▾</span>
                  </button>
                  <select value={sort} onChange={(e) => setSort(e.target.value as Sort)} aria-label="정렬">
                    <option value="no">가이드 번호순</option>
                    <option value="hot">🔥 인기순</option>
                    <option value="drive">차로 가까운 순</option>
                    <option value="rating">평점 높은 순</option>
                    <option value="reviews">리뷰 많은 순</option>
                  </select>
                </div>
                {showFilters && (
                  <div className="filter-more">
                    <div className="filter-label">음식 종류</div>
                    <div className="chips">
                      {CATEGORIES.map((c) => (
                        <button key={c} className={cats.includes(c) ? "on" : ""} onClick={() => toggleCat(c)} title={catMeta(c).hint}>
                          {catMeta(c).emoji} {c}
                        </button>
                      ))}
                    </div>
                    <div className="filter-label">금액대 <span className="muted">· 1인</span></div>
                    <div className="prices">
                      {PRICES.map((p) => (
                        <button key={p.level} className={prices.includes(p.level) ? "on" : ""} onClick={() => togglePrice(p.level)}>
                          <b>{p.label}</b><small>{p.range}</small>
                        </button>
                      ))}
                    </div>
                    <div className="filter-label">존</div>
                    <select value={area} onChange={(e) => setArea(e.target.value as AreaKey | "")} aria-label="존">
                      <option value="">전체 존</option>
                      {ZONE_ORDER.filter((k) => k !== "etc").map((k) => <option key={k} value={k}>{AREAS[k].emoji} {AREAS[k].label}</option>)}
                    </select>
                  </div>
                )}
                <div className="result-line">
                  <span><b>{filtered.length}</b>곳</span>
                  {filtering ? <button className="link" onClick={resetFilters}>필터 초기화</button> : null}
                </div>
              </div>

              {area && (
                <div className="area-banner" style={{ ["--zc" as any]: AREAS[area].color }}>
                  <span className="area-emoji">{AREAS[area].emoji}</span>
                  <span className="area-text"><b>{AREAS[area].label}</b><small>이 구역 가게 {filtered.length}곳{filtering && (q || mode !== "all" || cats.length || prices.length) ? " (다른 필터 적용 중)" : ""}</small></span>
                  <button className="btn sm" onClick={() => setArea("")}>전체 보기</button>
                </div>
              )}

              <ul className="list">
                {filtered.map((r) => {
                  const m = catMeta(r.category);
                  const p = priceOf(r.price_level);
                  return (
                    <li key={r.id}>
                      <button className={`card${hot.has(r.id) ? " is-hot" : ""}`} onClick={() => select(r)} style={{ ["--c" as any]: m.color }}>
                        <span className={`avatar${r.photo_thumb_url ? " has-photo" : " illust"}`}><img src={r.photo_thumb_url ?? illustOf(r)} alt="" loading="lazy" /><i>{numbers[r.id]}</i></span>
                        <span className="card-body">
                          <span className="li-top">
                            <strong>{r.name}</strong>
                            {r.good_for_vip && <span className="crown" title="접대·VIP 추천">👑</span>}
                          </span>
                          {(hot.has(r.id) || r.tags?.includes("카카오 랭킹")) && (
                            <span className="li-badges">
                              {hot.has(r.id) && <span className="hot-badge" title={hot.get(r.id)!.reasons.join(" · ")}>🔥 HOT</span>}
                              {r.tags?.includes("카카오 랭킹") && <span className="rank-badge">🏆 카카오 랭킹</span>}
                            </span>
                          )}
                          <span className="li-meta">
                            {r.category}{p ? ` · ${p.label}` : ""}{r.subcategory && r.subcategory !== r.category ? ` · ${r.subcategory}` : ""}
                          </span>
                          <span className="li-foot">
                            <span className="li-drive">🚗 {r.drive_min != null ? `${r.drive_min}분` : formatKm(fromHq(r.lat, r.lng))}</span>
                            {(() => { const sw = shuttleWalk(r.lat, r.lng); return sw ? <span className="li-shuttle" title={`${sw.stop.name} 정류장에서 도보 약 ${sw.walk}분`}>🚌 도보 {sw.walk}분</span> : null; })()}
                            {r.kakao_rating != null && <span className="li-kakao">카카오 {Number(r.kakao_rating).toFixed(1)}</span>}
                            {r.review_count > 0 && <span className="li-reviews">리뷰 {r.review_count}</span>}
                          </span>
                        </span>
                        <span className="card-side">{r.review_count > 0 ? <Score r={r} /> : null}</span>
                      </button>
                    </li>
                  );
                })}
                {filtered.length === 0 && <li className="empty">조건에 맞는 맛집이 없어요. 직접 추가해 주세요!</li>}
              </ul>
              <button className="share-cta" onClick={() => setShare({ kind: "app" })}>
                <span>📣</span>
                <span><b>동료에게 알려주세요</b><small>링크·QR로 공유하면 리뷰가 빨리 쌓여요</small></span>
              </button>
            </>
          )}
          <footer className="panel-foot">
            <span>{MAKER}<br /><span className="credit">일러스트: Microsoft Fluent Emoji (MIT)</span></span>
            <span className="foot-links">
              <button className="link" onClick={() => setCriteria({ tab: "rules" })}>선정 기준</button>
              <a className="link" href="/poster" target="_blank" rel="noreferrer">QR 포스터</a>
              <button className="link" onClick={() => setShowAdmin(true)}>{isAdmin ? "관리자 메뉴" : "관리자"}</button>
            </span>
          </footer>
        </aside>
        <section className={`map-wrap ${guide ? "guide" : "plain"}${view === "add" ? " picking" : ""}`}>
          <MapView
            restaurants={filtered.some((r) => r.id === selected?.id) || !selected ? filtered : [...filtered, selected]}
            numbers={numbers}
            hotIds={hot}
            guide={guide}
            selected={view === "detail" || view === "edit" ? selected : null}
            onSelect={select}
            picking={view === "add"}
            picked={picked}
            shuttleFocus={shuttleFocus}
            area={area}
            onArea={pickArea}
            onPick={(lat, lng) => { setPicked({ lat, lng, src: "map" }); if (isMobile() && snap === "peek") setSnap("half"); }}
          />
          {view === "add" && <div className="map-banner">지도를 눌러 위치를 지정하세요</div>}
        </section>
        {snap === "full" && <button className="map-fab" onClick={() => { setSnap("half"); panelRef.current?.scrollTo({ top: 0 }); }}>🗺️ 지도 보기</button>}
      </main>

      {showRec && <Recommend items={items} onClose={() => setShowRec(false)} onOpen={select}
        onShare={(r, intro) => { setShowRec(false); setShare({ kind: "place", r, intro }); }} />}
      {share && <ShareModal target={share} installPrompt={installPrompt} onClose={() => setShare(null)} />}
      {showAdmin && <AdminModal isAdmin={isAdmin} onClose={() => setShowAdmin(false)} onChange={setIsAdmin} onReload={reload}
        onKakao={() => { setShowAdmin(false); setShowKakao(true); }}
        onMenus={() => { setShowAdmin(false); setShowMenus(true); }}
        onPending={() => { setShowAdmin(false); setShowPending(true); }} pendingCount={pendingCount}
        onStats={() => { setShowAdmin(false); setShowStats(true); }} />}
      {showStats && isAdmin && <StatsModal onClose={() => setShowStats(false)} />}
      {criteria && <Criteria items={items} hot={hot} initialTab={criteria.tab} initialQuery={criteria.q} onClose={() => setCriteria(null)} onOpen={(r) => { setCriteria(null); select(r); }} />}
      {showPending && isAdmin && <Pending onClose={() => { setShowPending(false); refreshPending(); }} onChanged={() => { reload(); refreshPending(); }} />}
      {showKakao && isAdmin && <KakaoBulk items={items} onClose={() => setShowKakao(false)} onSaved={reload} />}
      {showMenus && isAdmin && <MenuBulk items={items} onClose={() => setShowMenus(false)} onOpen={(r) => { setShowMenus(false); select(r); }} />}
    </div>
  );
}
