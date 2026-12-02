"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, MAX_RATING, catMeta, priceOf } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";
import { Score } from "./Stars";

type Meal = "lunch" | "dinner";
type DinnerMood = "any" | "light" | "group" | "vip";

const MOODS: { key: DinnerMood; label: string }[] = [
  { key: "any", label: "🎲 아무거나" },
  { key: "light", label: "🍻 가볍게" },
  { key: "group", label: "👥 회식" },
  { key: "vip", label: "👑 접대·VIP" },
];

function weightOf(r: Restaurant, meal: Meal) {
  const score = r.review_count ? r.avg_rating / MAX_RATING : 0.55; // 리뷰 없는 곳도 기회를
  const trust = r.review_count >= 3 ? 1.15 : 1;
  const d = fromHq(r.lat, r.lng);
  const near = meal === "lunch" ? 1 / (1 + d / 1.5) : 1 / (1 + d / 6);
  return Math.max(0.02, score * score * trust * near);
}

function pickWeighted(list: Restaurant[], meal: Meal, exclude?: string) {
  const pool = list.filter((r) => r.id !== exclude);
  const src = pool.length ? pool : list;
  const ws = src.map((r) => weightOf(r, meal));
  let x = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < src.length; i++) { x -= ws[i]; if (x <= 0) return src[i]; }
  return src[src.length - 1];
}

export default function Recommend({ items, onClose, onOpen }: { items: Restaurant[]; onClose: () => void; onOpen: (r: Restaurant) => void }) {
  const [meal, setMeal] = useState<Meal>(() => (new Date().getHours() < 15 ? "lunch" : "dinner"));
  const [maxPrice, setMaxPrice] = useState(2);
  const [nearOnly, setNearOnly] = useState(true);
  const [mood, setMood] = useState<DinnerMood>("any");
  const [cats, setCats] = useState<string[]>([]);
  const [rolling, setRolling] = useState(false);
  const [reel, setReel] = useState<Restaurant | null>(null);
  const [result, setResult] = useState<Restaurant | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { setResult(null); setReel(null); }, [meal, maxPrice, nearOnly, mood, cats]);

  const candidates = useMemo(() => items.filter((r) => {
    if (!(r.meal_times ?? ["lunch", "dinner"]).includes(meal)) return false;
    if (cats.length && !cats.includes(r.category)) return false;
    const d = fromHq(r.lat, r.lng);
    if (meal === "lunch") {
      if ((r.price_level ?? 2) > maxPrice) return false;
      if (nearOnly && d > 3.5) return false;
    } else {
      if (mood === "light" && (r.price_level ?? 2) > 3) return false;
      if (mood === "group" && !r.good_for_group) return false;
      if (mood === "vip" && !(r.good_for_vip || r.has_private_room || r.vip_votes > 0)) return false;
    }
    return true;
  }), [items, meal, maxPrice, nearOnly, mood, cats]);

  const others = useMemo(() => {
    if (!result) return [];
    return candidates.filter((r) => r.id !== result.id)
      .sort((a, b) => weightOf(b, meal) - weightOf(a, meal)).slice(0, 3);
  }, [result, candidates, meal]);

  const roll = () => {
    if (!candidates.length || rolling) return;
    const final = pickWeighted(candidates, meal, result?.id);
    setRolling(true);
    setResult(null);
    let i = 0;
    const steps = 18;
    const tick = () => {
      setReel(candidates[Math.floor(Math.random() * candidates.length)]);
      i++;
      if (i < steps) timer.current = setTimeout(tick, 45 + i * i * 1.1);
      else { setReel(final); setResult(final); setRolling(false); }
    };
    tick();
  };

  const toggleCat = (c: string) => setCats((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]));
  const shown = result ?? reel;
  const meta = shown ? catMeta(shown.category) : null;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal recommend" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="메뉴 추천">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="rec-banner">
          <span className="rec-banner-emoji">{meal === "lunch" ? "☀️" : "🌙"}</span>
          <div>
            <h2>오늘 {meal === "lunch" ? "점심" : "저녁"} 뭐 먹지?</h2>
            <p>조건을 고르고 뽑기를 돌려보세요. 평점 높은 곳이 더 잘 나와요!</p>
          </div>
        </div>

        <div className="seg">
          <button className={meal === "lunch" ? "on" : ""} onClick={() => setMeal("lunch")}>☀️ 점심 추천</button>
          <button className={meal === "dinner" ? "on" : ""} onClick={() => setMeal("dinner")}>🌙 저녁 추천</button>
        </div>

        {meal === "lunch" ? (
          <div className="rec-opts">
            <div className="opt-label">💰 1인 예산</div>
            <div className="chips">
              {[[1, "1만원 이하"], [2, "2만원 이하"], [3, "4만원 이하"]].map(([lv, label]) => (
                <button key={lv} className={maxPrice === lv ? "on" : ""} onClick={() => setMaxPrice(lv as number)}>{label}</button>
              ))}
            </div>
            <label className="check"><input type="checkbox" checked={nearOnly} onChange={(e) => setNearOnly(e.target.checked)} /> HQ에서 3.5km 이내만 (점심시간 이동 고려)</label>
          </div>
        ) : (
          <div className="rec-opts">
            <div className="opt-label">🎯 저녁 자리</div>
            <div className="chips">
              {MOODS.map((m) => <button key={m.key} className={mood === m.key ? "on" : ""} onClick={() => setMood(m.key)}>{m.label}</button>)}
            </div>
          </div>
        )}
        <div className="rec-opts">
          <div className="opt-label">🍽 음식 종류 <span className="muted small">(선택 안 하면 전체)</span></div>
          <div className="chips">
            {CATEGORIES.map((c) => <button key={c} className={cats.includes(c) ? "on" : ""} onClick={() => toggleCat(c)}>{catMeta(c).emoji} {c}</button>)}
          </div>
        </div>

        <div className={`slot${rolling ? " rolling" : ""}${result ? " done" : ""}`} style={meta ? { ["--c" as any]: meta.color } : undefined}>
          {shown && meta ? (
            <>
              <div className="slot-emoji">{meta.emoji}</div>
              <div className="slot-name">{shown.name}</div>
              <div className="slot-sub">
                {shown.category}{shown.subcategory ? ` · ${shown.subcategory}` : ""} · {priceOf(shown.price_level)?.label ?? "-"} · {formatKm(fromHq(shown.lat, shown.lng))}
              </div>
              {result && <div className="slot-score"><Score r={result} /></div>}
            </>
          ) : (
            <div className="slot-empty">{candidates.length ? `후보 ${candidates.length}곳 대기 중 🎰` : "조건에 맞는 곳이 없어요 😢 조건을 바꿔보세요"}</div>
          )}
        </div>

        <div className="rec-actions">
          <button className="btn-candy big" disabled={!candidates.length || rolling} onClick={roll}>
            {rolling ? "두구두구…" : result ? "🎲 다시 뽑기" : "🎰 뽑기 시작!"}
          </button>
          {result && <button className="btn-soft big" onClick={() => onOpen(result)}>여기로 갈래요 →</button>}
        </div>

        {others.length > 0 && (
          <div className="rec-others">
            <div className="opt-label">이런 곳도 있어요</div>
            {others.map((r) => (
              <button key={r.id} className="rec-other" onClick={() => onOpen(r)}>
                <span>{catMeta(r.category).emoji}</span>
                <b>{r.name}</b>
                <span className="muted small">{priceOf(r.price_level)?.label} · {formatKm(fromHq(r.lat, r.lng))}</span>
                <Score r={r} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
