"use client";
import { useEffect, useState } from "react";
import { adminDecideRestaurant, adminListPending, adminRecomputeDrive } from "@/lib/data";
import { catMeta, priceOf } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant } from "@/lib/types";

/** 관리자: 익명 등록 신청 승인/거절 */
export default function Pending({ onClose, onChanged }: { onClose: () => void; onChanged: () => void }) {
  const [list, setList] = useState<Restaurant[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = () => adminListPending().then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const decide = async (r: Restaurant, approve: boolean) => {
    if (!approve && !confirm(`'${r.name}' 신청을 거절할까요? (삭제됩니다)`)) return;
    setBusy(r.id); setErr("");
    try {
      await adminDecideRestaurant(r.id, approve);
      setList((l) => (l ?? []).filter((x) => x.id !== r.id));
      if (approve) await adminRecomputeDrive("ids", { ids: [r.id] }).catch(() => {}); // 승인 즉시 점심 차량 시간 계산
      onChanged();
    }
    catch (e: any) { setErr(e.message); } finally { setBusy(null); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal pending" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="등록 승인">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">🆕</span>
          <div><h2>등록 신청 승인</h2><p>승인하면 지도에 공개되고, 거절하면 삭제돼요</p></div>
        </div>
        {err && <p className="err">{err}</p>}
        {list === null ? <p className="muted">불러오는 중…</p> : list.length === 0 ? (
          <p className="empty">대기 중인 신청이 없어요 👍</p>
        ) : (
          <ul className="pd-list">
            {list.map((r) => {
              const m = catMeta(r.category); const p = priceOf(r.price_level);
              const q = encodeURIComponent(`${r.name} ${r.address ?? "청라"}`);
              return (
                <li key={r.id}>
                  <div className="pd-head">
                    <span className="pd-emoji" style={{ background: `color-mix(in srgb, ${m.color} 18%, white)` }}>{m.emoji}</span>
                    <div className="pd-title">
                      <b>{r.name}</b>
                      <small>{[r.category, r.subcategory, p ? `1인 ${p.range}` : null].filter(Boolean).join(" · ")}</small>
                    </div>
                  </div>
                  <dl className="pd-info">
                    <dt>주소</dt><dd>{r.address ?? r.jibun_address ?? "—"}{r.address_detail ? ` ${r.address_detail}` : ""} <span className="muted">· HQ {formatKm(fromHq(r.lat, r.lng))}{r.location_verified ? " · 위치 확인됨" : ""}</span></dd>
                    {r.phone && (<><dt>전화</dt><dd>{r.phone}</dd></>)}
                    {r.signature && (<><dt>대표메뉴</dt><dd>{r.signature}</dd></>)}
                    {r.description && (<><dt>메모</dt><dd>{r.description}</dd></>)}
                    <dt>신청</dt><dd>{r.created_by ?? "익명"} · {new Date(r.created_at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" })}</dd>
                  </dl>
                  <div className="pd-actions">
                    <a className="btn sm kakao-btn" href={r.kakao_place_url ?? `https://map.kakao.com/?q=${q}`} target="_blank" rel="noreferrer">카카오맵 확인 ↗</a>
                    <span className="pd-gap" />
                    <button className="btn sm danger" disabled={busy === r.id} onClick={() => decide(r, false)}>거절</button>
                    <button className="btn sm primary" disabled={busy === r.id} onClick={() => decide(r, true)}>{busy === r.id ? "처리 중" : "승인"}</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
