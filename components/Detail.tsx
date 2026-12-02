"use client";
import { useEffect, useState } from "react";
import { addReview, deleteReview, listReviews } from "@/lib/data";
import { AREAS, MAX_RATING, PURPOSES, catMeta, priceOf } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import { splitAddress } from "@/lib/addr";
import type { Restaurant, Review } from "@/lib/types";
import { Score, StarInput, Stars } from "./Stars";

const NICK_KEY = "cnmap.nickname";

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}

export default function Detail({ r, no, onBack, onChanged }: { r: Restaurant; no?: number; onBack: () => void; onChanged: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [nickname, setNickname] = useState("");
  const [comment, setComment] = useState("");
  const [purpose, setPurpose] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    listReviews(r.id).then(setReviews).catch((e) => setMsg({ kind: "err", text: e.message })).finally(() => setLoading(false));
  };
  useEffect(() => {
    load();
    setMsg(null);
    try { setNickname(localStorage.getItem(NICK_KEY) ?? ""); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.id]);

  const flash = (key: string) => { setCopied(key); setTimeout(() => setCopied(null), 1600); };
  const copy = async (key: string, text: string) => { if (await copyText(text)) flash(key); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return setMsg({ kind: "err", text: "별점을 선택해 주세요." });
    if (password.length < 4) return setMsg({ kind: "err", text: "삭제용 비밀번호를 4자 이상 입력해 주세요." });
    setBusy(true);
    setMsg(null);
    try {
      await addReview({ restaurant_id: r.id, nickname: nickname.trim(), rating, comment: comment.trim(), visit_purpose: purpose || null, password });
      try { localStorage.setItem(NICK_KEY, nickname.trim()); } catch {}
      setRating(0); setComment(""); setPurpose(""); setPassword("");
      setMsg({ kind: "ok", text: "리뷰가 등록되었어요. 고마워요! 🎉" });
      load();
      onChanged();
    } catch (err: any) {
      setMsg({ kind: "err", text: err.message ?? "등록 실패" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const pw = prompt("작성할 때 입력한 비밀번호를 입력하세요");
    if (!pw) return;
    try {
      const ok = await deleteReview(id, pw);
      if (!ok) return alert("비밀번호가 일치하지 않습니다.");
      load();
      onChanged();
    } catch (e: any) {
      alert(e.message);
    }
  };

  const share = async () => {
    const url = `${location.origin}${location.pathname}?r=${encodeURIComponent(r.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: `${r.name} - 청라 맛집 가이드맵`, url });
      else if (await copyText(url)) flash("share");
    } catch {}
  };

  const meta = catMeta(r.category);
  const price = priceOf(r.price_level);
  const zone = AREAS[r.area as keyof typeof AREAS];
  const fullAddress = r.address ? [r.address, r.address_detail].filter(Boolean).join(" ") : null;
  const split = r.address ? splitAddress(r.address) : null;
  const extra = [split?.extra, r.address_detail].filter(Boolean).join(" · ");
  const q = encodeURIComponent(split ? split.navi : `${r.name} 청라`);
  const dist = fromHq(r.lat, r.lng);
  const dist5 = [7, 6, 5, 4, 3, 2, 1].map((n) => [n, reviews.filter((v) => v.rating === n).length] as const);
  const maxCount = Math.max(1, ...dist5.map(([, c]) => c));

  return (
    <div className="detail">
      <button className="back" onClick={onBack}>← 가이드 목록</button>

      <div className="ticket" style={{ ["--c" as any]: meta.color }}>
        <div className="ticket-top">
          <span className="ticket-emoji">{meta.emoji}</span>
          <div className="ticket-title">
            <div className="ticket-kicker">
              {no != null && <span className="no">No.{no}</span>}
              {zone && zone.label !== "기타" && <span>{zone.emoji} {zone.label}</span>}
            </div>
            <h2>{r.name}</h2>
            <div className="ticket-cats">
              <span className="chip solid">{r.category}</span>
              {r.subcategory && <span className="chip">{r.subcategory}</span>}
              {price && <span className="chip price">{price.label} <small>{price.range}</small></span>}
            </div>
          </div>
        </div>
        <div className="ticket-score">
          <Score r={r} />
          <div>
            <Stars value={r.avg_rating} size={15} />
            <div className="muted small">리뷰 {r.review_count}개 · HQ에서 {formatKm(dist)}</div>
          </div>
        </div>
        <div className="badges">
          {r.meal_times?.includes("lunch") && <span className="badge lunch">☀️ 점심</span>}
          {r.meal_times?.includes("dinner") && <span className="badge dinner">🌙 저녁</span>}
          {r.good_for_vip && <span className="badge vip">👑 접대·VIP</span>}
          {r.has_private_room && <span className="badge">🚪 룸</span>}
          {r.good_for_group && <span className="badge">👥 단체</span>}
          {r.vip_votes > 0 && <span className="badge vip">접대·감사 방문 {r.vip_votes}회</span>}
        </div>
      </div>

      {/* 내비 입력용 주소 */}
      <section className="navi">
        <div className="navi-head">🚗 내비게이션 입력용 주소</div>
        {fullAddress ? (
          <>
            <div className="navi-label">도로명</div>
            <div className="navi-addr">{split!.navi}</div>
            {extra && <div className="navi-detail">🏢 {extra}</div>}
            {r.jibun_address && (<><div className="navi-label">지번</div><div className="navi-jibun">{r.jibun_address}</div></>)}
            <div className="navi-actions">
              <button className="btn-candy" onClick={() => copy("addr", split!.navi)}>{copied === "addr" ? "✓ 복사됨" : "📋 도로명 복사"}</button>
              <button className="btn-soft" onClick={() => copy("name", r.name)}>{copied === "name" ? "✓ 복사됨" : "상호명 복사"}</button>
            </div>
            <p className="navi-tip">위 <b>도로명 주소</b>를 내비에 입력하세요. 건물명·층·호수는 도착 후 참고용이에요.</p>
          </>
        ) : (
          <>
            {r.jibun_address && (<><div className="navi-label">지번</div><div className="navi-addr">{r.jibun_address}</div></>)}
            <div className="navi-missing">⚠️ 정확한 도로명 주소가 아직 확인되지 않았어요. {r.address_note ?? ""}<br />내비에서 <b>상호명</b>으로 검색해 주세요.</div>
            <div className="navi-actions">
              <button className="btn-candy" onClick={() => copy("name", `${r.name} 청라`)}>{copied === "name" ? "✓ 복사됨" : "📋 검색어 복사"}</button>
              {r.jibun_address && <button className="btn-soft" onClick={() => copy("jibun", r.jibun_address!)}>{copied === "jibun" ? "✓ 복사됨" : "지번 복사"}</button>}
            </div>
          </>
        )}
        {r.parking && <div className="navi-row"><span>🅿️ 주차</span><b>{r.parking}</b></div>}
      </section>

      <dl className="info">
        {r.signature && (<><dt>🍽 대표메뉴</dt><dd>{r.signature}</dd></>)}
        {price && (<><dt>💰 금액대</dt><dd>{price.label} · 1인 {price.range} <span className="muted">({price.name})</span></dd></>)}
        {r.hours && (<><dt>🕐 영업</dt><dd>{r.hours}</dd></>)}
        {r.phone && (<><dt>📞 전화</dt><dd><a href={`tel:${r.phone}`}>{r.phone}</a></dd></>)}
        {r.description && (<><dt>📝 메모</dt><dd>{r.description}</dd></>)}
        {r.tags?.length > 0 && (<><dt>🏷 태그</dt><dd>{r.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</dd></>)}
      </dl>
      <p className="disclaimer">
        {!r.location_verified && "지도 핀은 대략 위치일 수 있어요. "}영업시간·전화번호는 바뀔 수 있으니 방문 전 확인하세요.
      </p>

      <div className="links">
        <a href={`https://map.kakao.com/?q=${q}`} target="_blank" rel="noreferrer">카카오맵</a>
        <a href={`https://map.naver.com/p/search/${q}`} target="_blank" rel="noreferrer">네이버지도</a>
        <button onClick={share}>{copied === "share" ? "✓ 링크 복사" : "🔗 공유"}</button>
      </div>

      <section className="reviews">
        <h3>⭐ 리뷰 & 별점 <span className="muted">({reviews.length})</span></h3>

        {reviews.length > 0 && (
          <div className="rdist">
            <div className="dist-score"><Score r={r} /><Stars value={r.avg_rating} size={12} /></div>
            <div className="dist-bars">
              {dist5.map(([n, c]) => (
                <div key={n} className="dist-row"><span>{n}</span><i><b style={{ width: `${(c / maxCount) * 100}%` }} /></i><span className="muted">{c}</span></div>
              ))}
            </div>
          </div>
        )}

        <form className="review-form" onSubmit={submit}>
          <StarInput value={rating} onChange={setRating} />
          <div className="row">
            <input required maxLength={20} placeholder="닉네임 (예: IT팀 김대리)" value={nickname} onChange={(e) => setNickname(e.target.value)} />
            <select value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-label="방문 목적">
              <option value="">방문 목적</option>
              {PURPOSES.map((p) => <option key={p}>{p}</option>)}
            </select>
          </div>
          <textarea required maxLength={500} rows={3} placeholder="맛, 양, 분위기, 룸·주차, 접대 적합도 등을 자유롭게 남겨주세요" value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="row">
            <input type="password" minLength={4} maxLength={30} placeholder="삭제용 비밀번호 (4자+)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn-candy" disabled={busy}>{busy ? "등록 중…" : "리뷰 등록"}</button>
          </div>
          {msg && <p className={msg.kind === "ok" ? "ok" : "err"}>{msg.text}</p>}
        </form>

        {loading ? (
          <p className="muted">불러오는 중…</p>
        ) : reviews.length === 0 ? (
          <p className="empty">아직 리뷰가 없어요. 첫 번째 리뷰어가 되어주세요! ✍️</p>
        ) : (
          <ul className="review-list">
            {reviews.map((v) => (
              <li key={v.id}>
                <div className="rv-head">
                  <span className="rv-score">{v.rating}<small>/{MAX_RATING}</small></span>
                  <strong>{v.nickname}</strong>
                  {v.visit_purpose && <span className="tag">{v.visit_purpose}</span>}
                  <span className="muted small">{new Date(v.created_at).toLocaleDateString("ko-KR")}</span>
                  <button className="link small" onClick={() => remove(v.id)}>삭제</button>
                </div>
                <Stars value={v.rating} size={12} />
                <p>{v.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
