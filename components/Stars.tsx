"use client";
export function Stars({ value, size = 14 }: { value: number; size?: number }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span className="stars" style={{ fontSize: size }} aria-label={`별점 ${value.toFixed(1)}점`}>
      <span className="stars-bg">★★★★★</span>
      <span className="stars-fg" style={{ width: `${pct}%` }}>★★★★★</span>
    </span>
  );
}

export function StarInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  return (
    <div className="star-input" role="radiogroup" aria-label="별점">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n}
          className={n <= value ? "on" : ""} onClick={() => onChange(n)} aria-label={`${n}점`}>★</button>
      ))}
      <span className="star-input-label">{value ? `${value}점` : "별점을 선택하세요"}</span>
    </div>
  );
}
