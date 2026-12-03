"use client";
import { useMemo, useState } from "react";
import { adminUpdateRestaurant } from "@/lib/data";
import { splitAddress } from "@/lib/addr";
import { catMeta } from "@/lib/config";
import type { Restaurant } from "@/lib/types";

type Row = { rating: string; count: string; url: string };
const today = () => new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const kakaoSearch = (r: Restaurant) =>
  r.kakao_place_url ?? `https://map.kakao.com/?q=${encodeURIComponent(`${r.name} ${r.address ? splitAddress(r.address).navi : "청라"}`)}`;

/** 관리자: 카카오맵 평점을 한 화면에서 빠르게 옮겨 적기 (자동 수집 아님) */
export default function KakaoBulk({ items, onClose, onSaved }: { items: Restaurant[]; onClose: () => void; onSaved: () => void }) {
  const [onlyEmpty, setOnlyEmpty] = useState(true);
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Record<string, Row>>({});
  const [status, setStatus] = useState<Record<string, "saving" | "ok" | string>>({});

  const list = useMemo(() => items
    .filter((r) => (!onlyEmpty || r.kakao_rating == null || status[r.id] === "ok") && (!q || r.name.includes(q)))
    .sort((a, b) => a.name.localeCompare(b.name, "ko")), [items, onlyEmpty, q, status]);
  const filled = items.filter((r) => r.kakao_rating != null).length;

  const rowOf = (r: Restaurant): Row => rows[r.id] ?? {
    rating: r.kakao_rating != null ? String(r.kakao_rating) : "", count: r.kakao_review_count != null ? String(r.kakao_review_count) : "", url: r.kakao_place_url ?? "",
  };
  const changed = (r: Restaurant) => {
    const x = rows[r.id]; if (!x) return false;
    return x.rating !== (r.kakao_rating != null ? String(r.kakao_rating) : "") || x.count !== (r.kakao_review_count != null ? String(r.kakao_review_count) : "") || x.url !== (r.kakao_place_url ?? "");
  };
  const set = (r: Restaurant, k: keyof Row, v: string) => setRows((m) => ({ ...m, [r.id]: { ...rowOf(r), [k]: v } }));

  const save = async (r: Restaurant) => {
    const x = rowOf(r);
    const rating = x.rating.trim() === "" ? null : Number(x.rating);
    const count = x.count.trim() === "" ? null : Number(x.count.replace(/,/g, ""));
    if (rating != null && (isNaN(rating) || rating < 0 || rating > 5)) return setStatus((s) => ({ ...s, [r.id]: "평점은 0~5" }));
    if (count != null && (isNaN(count) || count < 0)) return setStatus((s) => ({ ...s, [r.id]: "리뷰 수 확인" }));
    if (x.url && !/^https:\/\/(place\.)?map\.kakao\.com\//.test(x.url.trim())) return setStatus((s) => ({ ...s, [r.id]: "링크 형식 확인" }));
    setStatus((s) => ({ ...s, [r.id]: "saving" }));
    try {
      await adminUpdateRestaurant(r.id, {
        kakao_rating: rating == null ? null : Math.round(rating * 10) / 10, kakao_review_count: count,
        kakao_place_url: x.url.trim(), kakao_checked_at: rating == null ? null : today(),
      });
      setStatus((s) => ({ ...s, [r.id]: "ok" }));
      onSaved();
    } catch (e: any) { setStatus((s) => ({ ...s, [r.id]: e.message })); }
  };
  const saveAll = async () => { for (const r of items.filter(changed)) await save(r); };
  const pending = items.filter(changed).length;

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal kakao-bulk" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="카카오 평점 일괄 입력">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">⭐</span>
          <div><h2>카카오맵 평점 입력</h2><p>‘카카오맵’으로 열어 평점·리뷰 수를 보고 옮겨 적으세요 · 입력 {filled}/{items.length}곳</p></div>
        </div>
        <div className="kb-tools">
          <input type="search" placeholder="가게 이름 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
          <label className="check"><input type="checkbox" checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} /> 미입력만</label>
          <button className="btn sm primary" disabled={!pending} onClick={saveAll}>변경 {pending}건 저장</button>
        </div>
        <ul className="kb-list">
          {list.map((r) => {
            const x = rowOf(r); const st = status[r.id];
            return (
              <li key={r.id} className={st === "ok" ? "done" : ""}>
                <div className="kb-name">
                  <span>{catMeta(r.category).emoji}</span>
                  <div><b>{r.name}</b><small>{r.address ? splitAddress(r.address).navi : r.jibun_address ?? ""}</small></div>
                  <a className="btn sm kakao-btn" href={kakaoSearch(r)} target="_blank" rel="noreferrer">카카오맵 ↗</a>
                </div>
                <div className="kb-inputs">
                  <label>평점<input inputMode="decimal" placeholder="4.3" value={x.rating} onChange={(e) => set(r, "rating", e.target.value)} /></label>
                  <label>리뷰 수<input inputMode="numeric" placeholder="120" value={x.count} onChange={(e) => set(r, "count", e.target.value)} /></label>
                  <label className="kb-url">장소 링크 (선택)<input placeholder="https://place.map.kakao.com/…" value={x.url} onChange={(e) => set(r, "url", e.target.value)} /></label>
                  <button className="btn sm" disabled={!changed(r) || st === "saving"} onClick={() => save(r)}>
                    {st === "saving" ? "저장 중" : st === "ok" && !changed(r) ? "✓ 저장됨" : "저장"}
                  </button>
                </div>
                {st && st !== "ok" && st !== "saving" && <p className="err">{st}</p>}
              </li>
            );
          })}
          {list.length === 0 && <li className="empty">{onlyEmpty ? "모든 가게에 입력했어요 👍" : "검색 결과가 없어요"}</li>}
        </ul>
        <p className="hint">자동 수집이 아니라 관리자가 확인한 값을 저장합니다. 저장하면 확인 날짜가 함께 기록되고 상세 화면에 “카카오맵 4.3/5 · 26.12.03 기준”처럼 표시돼요.</p>
      </div>
    </div>
  );
}
