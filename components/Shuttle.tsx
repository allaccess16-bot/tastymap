"use client";
import { useEffect, useState } from "react";
import { INBOUND, OUTBOUND, STOPS, nextBus, seoulNow, type StopId } from "@/lib/shuttle";

/** 목록 상단 '점심 셔틀' 카드 — 다음 차 안내 + 시간표 */
export default function ShuttleCard({ onShowStop }: { onShowStop?: (s: StopId) => void }) {
  const [now, setNow] = useState<ReturnType<typeof seoulNow> | null>(null);
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<"out" | "in">("out");
  useEffect(() => {
    const tick = () => setNow(seoulNow());
    tick();
    const t = setInterval(tick, 30_000);
    return () => clearInterval(t);
  }, []);

  const nb = now ? nextBus(now) : null;
  const headline = !nb ? "평일 점심 운행"
    : nb.status === "weekend" ? "평일에만 운행해요"
    : nb.status === "holiday" ? `오늘은 ${nb.holiday}이라 운행하지 않아요`
    : nb.out ? `다음 출발 ${nb.out.time} · HQ ${nb.out.inMin === 0 ? "지금 출발" : `${nb.out.inMin}분 후`}`
    : nb.in ? `다음 복귀 ${nb.in.time} · 복지센터 ${nb.in.inMin === 0 ? "지금 출발" : `${nb.in.inMin}분 후`}`
    : "오늘 운행이 끝났어요";
  const tt = tab === "out" ? OUTBOUND : INBOUND;
  const nextIdx = nb ? (tab === "out" ? nb.out : nb.in)?.bus : undefined;
  const live = nb && nb.status !== "weekend" && nb.status !== "holiday" && nb.status !== "done" && (nb.out || nb.in) && ((nb.out?.inMin ?? nb.in?.inMin ?? 99) <= 30);

  return (
    <section className={`shuttle-card${open ? " open" : ""}`}>
      <button className="shuttle-head" onClick={() => { if (!open && now && now.min >= 12 * 60 + 10) setTab("in"); setOpen(!open); }} aria-expanded={open}>
        <span className="shuttle-ico" aria-hidden="true">🚌</span>
        <span className="shuttle-text">
          <b>점심 셔틀 <em>사내 운영</em></b>
          <small>{live && <i className="live-dot" />}{headline}</small>
        </span>
        <span className="shuttle-chev">{open ? "접기" : "시간표"}</span>
      </button>
      {open && (
        <div className="shuttle-body">
          <div className="seg2 sm">
            <button className={tab === "out" ? "on" : ""} onClick={() => setTab("out")}>가는 버스 (HQ 출발)</button>
            <button className={tab === "in" ? "on" : ""} onClick={() => setTab("in")}>오는 버스 (HQ 도착)</button>
          </div>
          <table className="tt">
            <thead>
              <tr><th />{tt.stops.map((s) => (
                <th key={s}><button className="link" onClick={() => onShowStop?.(s)}>{STOPS[s].name}{tab === "in" && s === "nk" ? <small> (건너편)</small> : null}</button></th>
              ))}</tr>
            </thead>
            <tbody>
              {tt.buses.map((b, i) => (
                <tr key={i} className={nextIdx === i + 1 ? "next" : ""}>
                  <th>{i + 1}호차{nextIdx === i + 1 && <i className="tt-next">다음</i>}</th>
                  {b.map((t, j) => <td key={j}>{t}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">평일 점심 · 정류장 이름을 누르면 지도에서 보여줘요. 가게 정보에 <b>🚌 셔틀 도보 N분</b>이 표시된 곳은 정류장에서 걸어갈 만한 곳이에요.</p>
        </div>
      )}
    </section>
  );
}
