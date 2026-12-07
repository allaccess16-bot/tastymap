"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  addMenuItems, addMenuPhoto, adminDeleteMenu, adminUpdateMenuItem, listMenu, uploadPhoto,
  type MenuItem, type MenuPhoto,
} from "@/lib/data";
import { parseMenuLines, won } from "@/lib/menuParse";
import type { Restaurant } from "@/lib/types";

const NICK_KEY = "cnmap.nickname";

function ItemEditor({ m, onDone }: { m: MenuItem; onDone: (changed: boolean) => void }) {
  const [name, setName] = useState(m.name);
  const [price, setPrice] = useState(m.price?.toString() ?? "");
  const [note, setNote] = useState(m.note ?? "");
  const [sig, setSig] = useState(m.is_signature);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await adminUpdateMenuItem(m.id, { name: name.trim(), price: price ? Number(price.replace(/\D/g, "")) : null, note: note.trim() || null, sig });
      onDone(true);
    } catch (e: any) { alert(e.message); setBusy(false); }
  };
  return (
    <li className="mi-edit">
      <input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} aria-label="메뉴명" />
      <input value={price} inputMode="numeric" placeholder="가격" onChange={(e) => setPrice(e.target.value)} aria-label="가격" />
      <input value={note} maxLength={40} placeholder="메모 (예: 시가, 2인 이상)" onChange={(e) => setNote(e.target.value)} aria-label="메모" />
      <label className="chk"><input type="checkbox" checked={sig} onChange={(e) => setSig(e.target.checked)} /> 대표</label>
      <div className="row">
        <button className="btn sm primary" disabled={busy || !name.trim()} onClick={save}>{busy ? "저장 중…" : "저장"}</button>
        <button className="btn sm ghost" onClick={() => onDone(false)}>취소</button>
      </div>
    </li>
  );
}

/** 가게 상세의 메뉴판: 메뉴판 사진 + 메뉴·가격 목록. 누구나 추가, 수정·삭제는 관리자 */
export default function Menu({ r, isAdmin, onZoom }: { r: Restaurant; isAdmin: boolean; onZoom: (url: string) => void }) {
  const [items, setItems] = useState<MenuItem[]>([]);
  const [photos, setPhotos] = useState<MenuPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);
  const [text, setText] = useState("");
  const [nick, setNick] = useState("");
  const [busy, setBusy] = useState<"" | "items" | "photo">("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  /** 늦게 도착한 이전 가게의 메뉴 응답은 버림 */
  const current = useRef(r.id);
  current.current = r.id;
  const load = (id = r.id) => listMenu(id)
    .then(({ items, photos }) => { if (current.current === id) { setItems(items); setPhotos(photos); } })
    .catch((e) => console.error("menu", e))
    .finally(() => { if (current.current === id) setLoading(false); });
  useEffect(() => {
    setItems([]); setPhotos([]);
    setLoading(true); setAdding(false); setMsg(null); setEditing(null); setShowAll(false); setText("");
    try { setNick(localStorage.getItem(NICK_KEY) ?? ""); } catch {}
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.id]);

  const parsed = useMemo(() => parseMenuLines(text), [text]);
  const signatures = useMemo(() => (r.signature ?? "").split(/[,·/]| 및 /).map((s) => s.trim()).filter(Boolean), [r.signature]);
  const kakaoMenu = r.kakao_place_url ? `${r.kakao_place_url.replace(/#.*$/, "")}#menuInfo` : `https://map.kakao.com/?q=${encodeURIComponent(`${r.name} 청라`)}`;
  const LIMIT = 8;
  const shown = showAll ? items : items.slice(0, LIMIT);
  const by = nick.trim() || "익명";
  const remember = () => { try { if (nick.trim()) localStorage.setItem(NICK_KEY, nick.trim()); } catch {} };

  const submit = async () => {
    if (!parsed.length) return;
    setBusy("items"); setMsg(null);
    try {
      const n = await addMenuItems(r.id, parsed, by);
      remember();
      setMsg({ ok: true, text: n ? `메뉴 ${n}개를 추가했어요. 고마워요!` : "이미 등록된 메뉴예요." });
      setText(""); setAdding(false); load();
    } catch (e: any) { setMsg({ ok: false, text: e.message }); } finally { setBusy(""); }
  };
  const onFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setBusy("photo"); setMsg(null);
    try {
      const { url, thumb } = await uploadPhoto(f);
      await addMenuPhoto(r.id, url, thumb, by);
      remember();
      setMsg({ ok: true, text: "메뉴판 사진을 올렸어요. 고마워요!" });
      load();
    } catch (err: any) { setMsg({ ok: false, text: err.message }); } finally { setBusy(""); }
  };
  const del = async (kind: "item" | "photo", id: string) => {
    if (!confirm(kind === "photo" ? "이 메뉴판 사진을 삭제할까요?" : "이 메뉴를 삭제할까요?")) return;
    try { await adminDeleteMenu(kind, id); load(); } catch (e: any) { alert(e.message); }
  };

  const empty = !loading && !items.length && !photos.length;

  return (
    <section className="menu">
      <div className="menu-head">
        <h3>📖 메뉴판 {items.length > 0 && <span className="muted">{items.length}</span>}</h3>
        <a className="link small" href={kakaoMenu} target="_blank" rel="noreferrer">카카오맵 메뉴 ↗</a>
      </div>

      {signatures.length > 0 && (
        <div className="menu-sig"><span>대표</span>{signatures.map((s) => <b key={s}>{s}</b>)}</div>
      )}

      {photos.length > 0 && (
        <div className="menu-photos">
          {photos.map((p) => (
            <div key={p.id} className="menu-photo">
              <button type="button" onClick={() => onZoom(p.photo_url)} aria-label="메뉴판 사진 크게 보기"><img src={p.photo_thumb_url} alt="메뉴판" loading="lazy" /></button>
              {isAdmin && <button className="mp-del" onClick={() => del("photo", p.id)} aria-label="사진 삭제">✕</button>}
            </div>
          ))}
        </div>
      )}

      {items.length > 0 && (
        <ul className="menu-list">
          {shown.map((m) => editing === m.id
            ? <ItemEditor key={m.id} m={m} onDone={(c) => { setEditing(null); if (c) load(); }} />
            : (
              <li key={m.id} className={`${m.is_signature ? "sig" : ""}${m.price == null && m.note !== "시가" ? " nop" : ""}`}>
                <span className="mi-name">{m.is_signature && <i className="mi-badge">대표</i>}{m.name}{m.note && m.note !== "시가" && <small> · {m.note}</small>}</span>
                {(m.price != null || m.note === "시가") && <>
                  <span className="mi-dots" aria-hidden="true" />
                  <span className="mi-price">{m.price != null ? won(m.price) : "시가"}</span>
                </>}
                {isAdmin && (
                  <span className="mi-admin">
                    <button className="link small" onClick={() => setEditing(m.id)}>수정</button>
                    <button className="link small danger" onClick={() => del("item", m.id)}>삭제</button>
                  </span>
                )}
              </li>
            ))}
        </ul>
      )}
      {items.length > LIMIT && (
        <button className="btn sm ghost menu-more" onClick={() => setShowAll((v) => !v)}>{showAll ? "접기" : `메뉴 ${items.length - LIMIT}개 더 보기`}</button>
      )}

      {empty && (
        <p className="menu-empty">아직 메뉴판이 없어요. 다녀오셨다면 <b>메뉴판 사진</b>을 찍어 올리거나 메뉴를 입력해 주세요.</p>
      )}
      {(items.length > 0 || photos.length > 0) && (
        <p className="hint">{items.length > 0 && items.every((m) => m.price == null) ? "가격 정보가 없는 메뉴판이에요. " : ""}동료들이 올린 정보라 가격이 바뀌었을 수 있어요.</p>
      )}

      {!adding ? (
        <div className="menu-actions">
          <button className="btn sm" disabled={!!busy} onClick={() => fileRef.current?.click()}>{busy === "photo" ? "올리는 중…" : "📷 메뉴판 사진 올리기"}</button>
          <button className="btn sm primary" onClick={() => setAdding(true)}>📋 카카오맵에서 메뉴 가져오기</button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onFile} />
        </div>
      ) : (
        <div className="menu-form">
          <ol className="kakao-steps">
            <li><a className="btn sm kakao-btn" href={kakaoMenu} target="_blank" rel="noreferrer">카카오맵에서 이 가게 열기 ↗</a></li>
            <li><b>메뉴</b> 탭의 메뉴 목록을 길게 눌러(PC는 드래그) <b>복사</b></li>
            <li>아래 칸에 <b>그대로 붙여넣기</b> → 이름·가격이 자동으로 정리돼요</li>
          </ol>
          <label>메뉴 붙여넣기 <span className="muted">· 직접 쓸 땐 한 줄에 “메뉴명 가격”</span>
            <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} autoFocus
              placeholder={"카카오맵에서 복사한 메뉴를 그대로 붙여넣거나\n김치찌개 9,000원\n★제육볶음 11000   ← ★는 대표메뉴\n모둠회(중) 시가"} />
          </label>
          {parsed.length > 0 && (
            <ul className="menu-list preview">
              {parsed.map((m, i) => (
                <li key={i} className={m.sig ? "sig" : ""}>
                  <span className="mi-name">{m.sig && <i className="mi-badge">대표</i>}{m.name}</span>
                  <span className="mi-dots" aria-hidden="true" />
                  <span className="mi-price">{m.price != null ? won(m.price) : m.note ?? "가격 없음"}</span>
                </li>
              ))}
            </ul>
          )}
          <input maxLength={20} placeholder="닉네임 (선택)" value={nick} onChange={(e) => setNick(e.target.value)} />
          <div className="row">
            <button className="btn sm primary" disabled={!parsed.length || !!busy} onClick={submit}>{busy === "items" ? "저장 중…" : `메뉴 ${parsed.length || ""}개 추가`}</button>
            <button className="btn sm ghost" onClick={() => { setAdding(false); setText(""); }}>취소</button>
          </div>
        </div>
      )}
      {msg && <p className={msg.ok ? "ok" : "err"}>{msg.text}</p>}
    </section>
  );
}
