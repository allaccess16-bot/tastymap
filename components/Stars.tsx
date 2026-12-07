"use client";
import { MAX_RATING } from "@/lib/config";

const STARS = "★".repeat(MAX_RATING);

export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const pct = Math.max(0, Math.min(100, (value / MAX_RATING) * 100));
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`${MAX_RATING}점 만점에 ${value.toFixed(1)}점`}>
      <span className="stars-bg">{STARS}</span>
      <span className="stars-fg" style={{ width: `${pct}%` }}>{STARS}</span>
    </span>
  );
}

const LABELS = ["", "별로예요", "아쉬워요", "그저 그래요", "괜찮아요", "좋아요", "아주 좋아요", "인생 맛집!"];

export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="star-input" role="radiogroup" aria-label={`별점 (${MAX_RATING}점 만점)`}>
      <div className="star-row">
        {Array.from({ length: MAX_RATING }, (_, i) => i + 1).map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n}
            className={n <= value ? "on" : ""} onClick={() => onChange(n)} aria-label={`${n}점`}>★</button>
        ))}
      </div>
      <span className="star-input-label">{value ? <><b>{value}</b> / {MAX_RATING}점 · {LABELS[value]}</> : `탭해서 평가 (${MAX_RATING}점 만점)`}</span>
    </div>
  );
}

export function Score({ r }: { r: { avg_rating: number; review_count: number } }) {
  return r.review_count
    ? <span className="score"><b>{r.avg_rating.toFixed(1)}</b><small>/{MAX_RATING}</small></span>
    : <span className="score none">리뷰 없음</span>;
}
