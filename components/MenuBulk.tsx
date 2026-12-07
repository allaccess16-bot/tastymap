"use client";
import { useEffect, useMemo, useState } from "react";
import { addMenuItems, menuCounts, type MenuCount } from "@/lib/data";
import { parseMenuLines, won } from "@/lib/menuParse";
import { splitAddress } from "@/lib/addr";
import { catMeta } from "@/lib/config";
import type { Restaurant } from "@/lib/types";

type Filter = "empty" | "few" | "all";
const FEW = 5;
const kakaoMenuUrl = (r: Restaurant) => r.kakao_place_url
  ? `${r.kakao_place_url.replace(/#.*$/, "")}#menuInfo`
  : `https://map.kakao.com/?q=${encodeURIComponent(`${r.name} ${r.address ? splitAddress(r.address).navi : "청라"}`)}`;

/** 관리자: 메뉴판이 없는(적은) 가게를 한 화면에서 점검하고 카카오맵 메뉴를 붙여넣어 등록 */
export default function MenuBulk({ items, onClose, onOpen }: { items: Restaurant[]; onClose: () => void; onOpen: (r: Restaurant) => void }) {
  const [counts, setCounts] = useState<Map<string, MenuCount> | null>(null);
  const [err, setErr] = useState("");
  const [filter, setFilter] = useState<Filter>("empty");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<Record<string, "saving" | { ok: boolean; text: string }>>({});

  const load = () => menuCounts().then(setCounts).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  const cnt = (r: Restaurant) => counts?.get(r.id) ?? { items: 0, photos: 0, updated_at: null };
  const done = items.filter((r) => { const c = cnt(r); return c.items > 0 || c.photos > 0; }).length;
  const list = useMemo(() => items
    .filter((r) => {
      const c = cnt(r);
      if (q && !r.name.includes(q.trim())) return false;
      if (filter === "empty") return (c.items === 0 && c.photos === 0) || (typeof status[r.id] === "object" && (status[r.id] as any).ok);
      if (filter === "few") return c.items < FEW;
      return true;
    })
    .sort((a, b) => cnt(a).items - cnt(b).items || a.name.localeCompare(b.name, "ko")),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [items, counts, filter, q, status]);

  const save = async (r: Restaurant) => {
    const parsed = parseMenuLines(text[r.id] ?? "");
    if (!parsed.length) return;
    setStatus((s) => ({ ...s, [r.id]: "saving" }));
    try {
      const n = await addMenuItems(r.id, parsed, "관리자");
      setStatus((s) => ({ ...s, [r.id]: { ok: true, text: n ? `메뉴 ${n}개 등록` : "이미 등록된 메뉴예요" } }));
      setText((t) => ({ ...t, [r.id]: "" }));
      setOpen(null);
      load();
    } catch (e: any) { setStatus((s) => ({ ...s, [r.id]: { ok: false, text: e.message } })); }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal kakao-bulk menu-bulk" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="메뉴판 점검">
        <button className="modal-x" onClick={onClose} aria-label="닫기">✕</button>
        <div className="modal-head">
          <span className="modal-icon">📖</span>
          <div><h2>메뉴판 점검</h2><p>메뉴판 등록 {counts ? `${done}/${items.length}곳` : "확인 중…"} · 카카오맵 메뉴를 복사해 붙여넣으세요</p></div>
        </div>
        {counts && (
          <div className="mb-progress" aria-hidden="true"><i style={{ width: `${(done / Math.max(1, items.length)) * 100}%` }} /></div>
        )}
        <div className="kb-tools">
          <input type="search" placeholder="가게 이름 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="seg2 sm mb-filter">
            <button className={filter === "empty" ? "on" : ""} onClick={() => setFilter("empty")}>미등록</button>
            <button className={filter === "few" ? "on" : ""} onClick={() => setFilter("few")}>{FEW}개 미만</button>
            <button className={filter === "all" ? "on" : ""} onClick={() => setFilter("all")}>전체</button>
          </div>
        </div>
        {err && <p className="err">{err}</p>}
        <ul className="kb-list">
          {!counts && !err && <li className="empty">불러오는 중…</li>}
          {counts && list.map((r) => {
            const c = cnt(r); const st = status[r.id]; const isOpen = open === r.id;
            const parsed = isOpen ? parseMenuLines(text[r.id] ?? "") : [];
            return (
              <li key={r.id} className={typeof st === "object" && st.ok ? "done" : ""}>
                <div className="kb-name">
                  <span>{catMeta(r.category).emoji}</span>
                  <div>
                    <button className="link mb-title" onClick={() => onOpen(r)}><b>{r.name}</b></button>
                    <small>
                      <span className={`mb-count${c.items ? "" : " zero"}`}>{c.items ? `메뉴 ${c.items}개` : "메뉴 없음"}</span>
                      {c.photos > 0 && <> · 사진 {c.photos}장</>}
                      {c.updated_at && <> · {c.updated_at.slice(2, 10).replaceAll("-", ".")}</>}
                    </small>
                  </div>
                  <a className="btn sm kakao-btn" href={kakaoMenuUrl(r)} target="_blank" rel="noreferrer">카카오맵 ↗</a>
                  <button className="btn sm" onClick={() => setOpen(isOpen ? null : r.id)}>{isOpen ? "닫기" : "붙여넣기"}</button>
                </div>
                {isOpen && (
                  <div className="mb-paste">
                    <textarea rows={5} autoFocus value={text[r.id] ?? ""} onChange={(e) => setText((t) => ({ ...t, [r.id]: e.target.value }))}
                      placeholder={"카카오맵 ‘메뉴’ 탭을 복사해 그대로 붙여넣기\n(직접 쓸 땐 한 줄에 “메뉴명 가격”)"} />
                    {parsed.length > 0 && (
                      <ul className="menu-list preview">
                        {parsed.slice(0, 6).map((m, i) => (
                          <li key={i}><span className="mi-name">{m.sig && <i className="mi-badge">대표</i>}{m.name}</span><span className="mi-dots" /><span className="mi-price">{m.price != null ? won(m.price) : m.note ?? ""}</span></li>
                        ))}
                        {parsed.length > 6 && <li className="muted small">… 외 {parsed.length - 6}개</li>}
                      </ul>
                    )}
                    <button className="btn sm primary" disabled={!parsed.length || st === "saving"} onClick={() => save(r)}>
                      {st === "saving" ? "저장 중…" : `메뉴 ${parsed.length || ""}개 등록`}
                    </button>
                  </div>
                )}
                {typeof st === "object" && <p className={st.ok ? "ok" : "err"}>{st.text}</p>}
              </li>
            );
          })}
          {counts && list.length === 0 && <li className="empty">{filter === "empty" ? "모든 가게에 메뉴판이 있어요 👍" : "해당하는 가게가 없어요"}</li>}
        </ul>
        <p className="hint">가게 이름을 누르면 상세 화면에서 메뉴를 확인·수정할 수 있어요. 잘못 들어간 메뉴는 상세 화면 메뉴판의 ‘삭제’로 지워요.</p>
      </div>
    </div>
  );
}
