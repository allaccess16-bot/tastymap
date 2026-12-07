"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, catMeta, priceOf } from "@/lib/config";
import { ratingScore } from "@/lib/rating";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";
import { Score } from "./Stars";
import { track } from "@/lib/track";
import { illustOf } from "@/lib/illust";

type Meal = "lunch" | "dinner";
type DinnerMood = "any" | "light" | "group" | "vip";

const MOODS: { key: DinnerMood; label: string }[] = [
  { key: "any", label: "🎲 아무거나" },
  { key: "light", label: "🍻 가볍게" },
  { key: "group", label: "👥 회식" },
  { key: "vip", label: "👑 접대·VIP" },
];

const driveMin = (r: Restaurant) => r.drive_min ?? Math.ceil(fromHq(r.lat, r.lng) * 3 + 5);

/** 평점(리뷰 수로 신뢰도 보정 — lib/rating.ts) × 가까운 정도 */
function weightOf(r: Restaurant, meal: Meal) {
  const score = ratingScore(r);
  const m = driveMin(r);
  const near = meal === "lunch" ? 1 / (1 + Math.max(0, m - 8) / 6) : 1 / (1 + m / 30);
  return Math.max(0.02, score * score * near);
}

function pickWeighted(list: Restaurant[], meal: Meal, exclude?: string) {
  const pool = list.filter((r) => r.id !== exclude);
  const src = pool.length ? pool : list;
  const ws = src.map((r) => weightOf(r, meal));
  let x = Math.random() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < src.length; i++) { x -= ws[i]; if (x <= 0) return src[i]; }
  return src[src.length - 1];
}

export default function Recommend({ items, onClose, onOpen, onShare }: { items: Restaurant[]; onClose: () => void; onOpen: (r: Restaurant) => void; onShare: (r: Restaurant, intro: string) => void }) {
  const [meal, setMeal] = useState<Meal>(() => (new Date().getHours() < 15 ? "lunch" : "dinner"));
  const [maxPrice, setMaxPrice] = useState(2);
  const [nearOnly, setNearOnly] = useState(true);
  const [mood, setMood] = useState<DinnerMood>("any");
  const [cats, setCats] = useState<string[]>([]);
  const [rolling, setRolling] = useState(false);
  const [reel, setReel] = useState<Restaurant | null>(null);
  const [result, setResult] = useState<Restaurant | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** 뽑기 회차 — 조건이 바뀌거나 닫히면 올려서, 이전 회차 타이머가 결과를 덮어쓰지 못하게 함 */
  const run = useRef(0);
  const cancelRoll = () => { run.current++; clearTimeout(timer.current); timer.current = undefined; };

  useEffect(() => cancelRoll, []);
  // 조건이 바뀌면 진행 중인 뽑기를 취소하고 결과를 비움 (이전 조건의 후보가 결과로 나오지 않게)
  useEffect(() => { cancelRoll(); setRolling(false); setResult(null); setReel(null); }, [meal, maxPrice, nearOnly, mood, cats]);

  const candidates = useMemo(() => items.filter((r) => {
    if (!(r.meal_times ?? ["lunch", "dinner"]).includes(meal)) return false;
    if (cats.length && !cats.includes(r.category)) return false;
    if (meal === "lunch") {
      if ((r.price_level ?? 2) > maxPrice) return false;
      if (nearOnly && driveMin(r) > 15) return false;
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
    track("recommend");
    if (!candidates.length || rolling) return;
    cancelRoll();
    const my = run.current;
    const pool = candidates;
    const final = pickWeighted(pool, meal, result?.id);
    setRolling(true);
    setResult(null);
    let i = 0;
    const steps = 18;
    const tick = () => {
      if (run.current !== my) return; // 취소된 회차
      setReel(pool[Math.floor(Math.random() * pool.length)]);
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
        <div className="modal-head sun">
          <span className="modal-icon">{meal === "lunch" ? "☀️" : "🌙"}</span>
          <div>
            <h2>오늘 {meal === "lunch" ? "점심" : "저녁"} 뭐 먹지?</h2>
            <p>조건을 고르고 뽑기를 돌려보세요. 평점 높은 곳이 더 잘 나와요!</p>
          </div>
        </div>

        <div className="seg2">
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
            <label className="check"><input type="checkbox" checked={nearOnly} onChange={(e) => setNearOnly(e.target.checked)} /> 점심시간 차로 15분 이내만</label>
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
              <div className="slot-emoji"><img src={shown.photo_thumb_url ?? illustOf(shown)} alt="" /></div>
              <div className="slot-name">{shown.name}</div>
              <div className="slot-sub">
                {shown.category}{shown.subcategory && shown.subcategory !== shown.category ? ` · ${shown.subcategory}` : ""} · {priceOf(shown.price_level)?.label ?? "-"} · 🚗 {shown.drive_min != null ? `${shown.drive_min}분` : formatKm(fromHq(shown.lat, shown.lng))}
              </div>
              {result && <div className="slot-score"><Score r={result} /></div>}
            </>
          ) : (
            <div className="slot-empty">{candidates.length ? `후보 ${candidates.length}곳 대기 중 🎰` : "조건에 맞는 곳이 없어요 😢 조건을 바꿔보세요"}</div>
          )}
        </div>

        <div className="rec-actions">
          <button className="btn accent lg" disabled={!candidates.length || rolling} onClick={roll}>
            {rolling ? "두구두구…" : result ? "🎲 다시 뽑기" : "🎰 뽑기 시작!"}
          </button>
          {result && <button className="btn lg" onClick={() => onOpen(result)}>여기로 갈래요 →</button>}
          {result && <button className="btn lg" onClick={() => onShare(result, meal === "lunch" ? "🍚 오늘 점심 여기 어때요? (뽑기 당첨!)" : "🌙 오늘 저녁 여기 어때요? (뽑기 당첨!)")}>📤 같이 갈 사람?</button>}
        </div>

        {others.length > 0 && (
          <div className="rec-others">
            <div className="opt-label">이런 곳도 있어요</div>
            {others.map((r) => (
              <button key={r.id} className="rec-other" onClick={() => onOpen(r)}>
                <span>{catMeta(r.category).emoji}</span>
                <b>{r.name}</b>
                <span className="muted small">{priceOf(r.price_level)?.label} · 🚗 {r.drive_min != null ? `${r.drive_min}분` : formatKm(fromHq(r.lat, r.lng))}</span>
                <Score r={r} />
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
