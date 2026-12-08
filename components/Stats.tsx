"use client";
import { useEffect, useState } from "react";
import { adminStats, type AdminStats } from "@/lib/data";

const SRC: Record<string, string> = { direct: "직접 접속", share: "공유 링크", qr: "QR 코드", poster: "포스터 QR", pwa: "홈 화면 앱" };
const fmt = (n: number) => n.toLocaleString("ko-KR");
const md = (d: string) => { const [, m, day] = d.split("-"); return `${Number(m)}/${Number(day)}`; };

function DailyChart({ data, metric }: { data: AdminStats["daily"]; metric: "visitors" | "views" }) {
  const [hover, setHover] = useState<number | null>(null);
  const W = 560, H = 180, padL = 30, padB = 22, padT = 10;
  const max = Math.max(1, ...data.map((d) => d[metric]));
  const nice = max <= 5 ? 5 : Math.ceil(max / 5) * 5;
  const bw = (W - padL) / data.length;
  const y = (v: number) => padT + (H - padT - padB) * (1 - v / nice);
  const ticks = [0, nice / 2, nice];
  return (
    <div className="st-chart" onMouseLeave={() => setHover(null)}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`최근 14일 일별 ${metric === "visitors" ? "방문자" : "조회수"}`}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={padL} x2={W} y1={y(t)} y2={y(t)} className="st-grid" />
            <text x={padL - 6} y={y(t) + 4} className="st-axis" textAnchor="end">{fmt(Math.round(t))}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const v = d[metric], x = padL + i * bw + bw * 0.18, w = bw * 0.64, top = y(v), base = y(0), h = Math.max(0, base - top);
          const r = Math.min(4, w / 2, h);
          const path = h <= 0 ? "" : `M${x},${base} V${top + r} Q${x},${top} ${x + r},${top} H${x + w - r} Q${x + w},${top} ${x + w},${top + r} V${base} Z`;
          return (
            <g key={d.d} onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} tabIndex={0}>
              <rect x={padL + i * bw} y={padT} width={bw} height={H - padT - padB} fill="transparent" />
              {path && <path d={path} className={`st-bar${hover === i ? " on" : ""}`} />}
              {(i % 2 === 1 || data.length <= 7) && <text x={x + w / 2} y={H - 6} className="st-axis" textAnchor="middle">{md(d.d)}</text>}
            </g>
          );
        })}
      </svg>
      {hover != null && (
        <div className="st-tip" style={{ left: `${((padL + (hover + 0.5) * bw) / W) * 100}%` }}>
          <b>{md(data[hover].d)}</b>
          <span>방문자 <b>{fmt(data[hover].visitors)}</b></span>
          <span>조회수 <b>{fmt(data[hover].views)}</b></span>
        </div>
      )}
    </div>
  );
}

function RankBars({ rows, unit }: { rows: { label: string; n: number }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  if (!rows.length) return <p className="hint">아직 기록이 없어요.</p>;
  return (
    <ol className="st-rank">
      {rows.map((r, i) => (
        <li key={r.label} title={`${r.label}: ${fmt(r.n)}${unit}`}>
          <span className="st-rank-no">{i + 1}</span>
          <span className="st-rank-label">{r.label}</span>
          <span className="st-rank-bar"><i style={{ width: `${(r.n / max) * 100}%` }} /></span>
          <span className="st-rank-n">{fmt(r.n)}{unit}</span>
        </li>
      ))}
    </ol>
  );
}

export default function StatsModal({ onClose }: { onClose: () => void }) {
  const [s, setS] = useState<AdminStats | null>(null);
  const [err, setErr] = useState("");
  const [metric, setMetric] = useState<"visitors" | "views">("visitors");
  const [table, setTable] = useState(false);
  const load = () => adminStats().then(setS).catch((e) => setErr(e.message));
  useEffect(() => { load(); const t = setInterval(load, 60_000); return () => clearInterval(t); }, []);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal stats-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="방문 통계">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">📊</span>
          <div><h2>방문 통계</h2><p>{s?.since ? `${new Date(s.since).toLocaleDateString("ko-KR")}부터 기록 · 1분마다 새로고침` : "기록을 시작했어요"} · 관리자 방문은 제외</p></div>
        </div>
        {err && <p className="err">{err}</p>}
        {!s ? !err && <p className="muted">불러오는 중…</p> : (
          <>
            <div className="st-kpis">
              <div className="st-kpi live"><span><i className="live-dot" />지금 접속 중</span><b>{fmt(s.live)}</b><small>최근 5분</small></div>
              <div className="st-kpi"><span>오늘 방문자</span><b>{fmt(s.today_visitors)}</b><small>조회 {fmt(s.today_views)}회</small></div>
              <div className="st-kpi"><span>누적 방문자</span><b>{fmt(s.total_visitors)}</b><small>브라우저 기준</small></div>
              <div className="st-kpi"><span>총 방문</span><b>{s.total_visits == null ? "—" : fmt(s.total_visits)}</b><small>같은 사람도 하루 1회씩</small></div>
              <div className="st-kpi"><span>누적 조회수</span><b>{fmt(s.total_views)}</b><small>가게 상세 {fmt(s.total_place_views)}회</small></div>
            </div>
            <div className="st-mini">
              <span>📤 공유 <b>{fmt(s.shares)}</b></span>
              <span>🎰 추천 뽑기 <b>{fmt(s.recommends)}</b></span>
              <span>📱 모바일 <b>{s.mobile_ratio ?? 0}%</b></span>
            </div>

            <section className="st-sec">
              <div className="st-sec-head">
                <h3>최근 14일</h3>
                <div className="seg2 st-seg">
                  <button className={metric === "visitors" ? "on" : ""} onClick={() => setMetric("visitors")}>방문자</button>
                  <button className={metric === "views" ? "on" : ""} onClick={() => setMetric("views")}>조회수</button>
                </div>
              </div>
              <DailyChart data={s.daily} metric={metric} />
              <button className="link small" onClick={() => setTable((v) => !v)}>{table ? "표 닫기" : "표로 보기"}</button>
              {table && (
                <table className="st-table">
                  <thead><tr><th>날짜</th><th>방문자</th><th>조회수</th></tr></thead>
                  <tbody>{[...s.daily].reverse().map((d) => <tr key={d.d}><td>{md(d.d)}</td><td>{fmt(d.visitors)}</td><td>{fmt(d.views)}</td></tr>)}</tbody>
                </table>
              )}
            </section>

            <div className="st-two">
              <section className="st-sec">
                <h3>많이 본 가게 <span className="muted small">최근 30일 · 상세 조회</span></h3>
                <RankBars rows={s.top_places.map((p) => ({ label: p.name, n: p.n }))} unit="회" />
              </section>
              <section className="st-sec">
                <h3>유입 경로 <span className="muted small">방문자 수</span></h3>
                <RankBars rows={s.sources.map((x) => ({ label: SRC[x.src] ?? x.src, n: x.n }))} unit="명" />
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
