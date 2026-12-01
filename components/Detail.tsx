"use client";
import { useEffect, useState } from "react";
import { addReview, deleteReview, listReviews } from "@/lib/data";
import { AREAS, CATEGORY_COLOR, PRICE_LABEL, PURPOSES } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import type { Restaurant, Review } from "@/lib/types";
import { StarInput, Stars } from "./Stars";

const NICK_KEY = "cnmap.nickname";

export default function Detail({ r, onBack, onChanged }: { r: Restaurant; onBack: () => void; onChanged: () => void }) {
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(0);
  const [nickname, setNickname] = useState("");
  const [comment, setComment] = useState("");
  const [purpose, setPurpose] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);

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
      setMsg({ kind: "ok", text: "평가가 등록되었습니다. 감사합니다!" });
      load();
      onChanged();
    } catch (err: any) {
      setMsg({ kind: "err", text: err.message ?? "등록 실패" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: string) => {
    const pw = prompt("작성 시 입력한 비밀번호를 입력하세요");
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
      if (navigator.share) await navigator.share({ title: `${r.name} - 청라 맛집지도`, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500); }
    } catch {}
  };

  const q = encodeURIComponent(`${r.name} ${r.address?.includes("청라") ? "청라" : ""}`.trim());
  const area = AREAS[r.area as keyof typeof AREAS]?.label ?? r.area;
  const purposeCounts = PURPOSES.map((p) => [p, reviews.filter((v) => v.visit_purpose === p).length] as const).filter(([, n]) => n > 0);

  return (
    <div className="detail">
      <button className="back" onClick={onBack}>← 목록</button>
      <div className="detail-head">
        <span className="cat" style={{ background: CATEGORY_COLOR[r.category] ?? "#868e96" }}>{r.category}</span>
        <h2>{r.name}</h2>
        <div className="rating-row">
          <Stars value={r.avg_rating} size={18} />
          <strong>{r.review_count ? r.avg_rating.toFixed(1) : "-"}</strong>
          <span className="muted">리뷰 {r.review_count}개 · HQ에서 {formatKm(fromHq(r.lat, r.lng))}</span>
        </div>
        <div className="badges">
          {r.good_for_vip && <span className="badge vip">접대·VIP 추천</span>}
          {r.has_private_room && <span className="badge">룸</span>}
          {r.good_for_group && <span className="badge">단체/회식</span>}
          {r.vip_votes > 0 && <span className="badge vip-soft">접대·감사 방문 {r.vip_votes}회</span>}
        </div>
      </div>

      <dl className="info">
        {r.signature && (<><dt>대표메뉴</dt><dd>{r.signature}</dd></>)}
        {r.price_level && (<><dt>가격대</dt><dd>{PRICE_LABEL[r.price_level]} <span className="muted">(1인)</span></dd></>)}
        <dt>위치</dt>
        <dd>
          {r.address ?? "-"} <span className="muted">· {area}</span>
          {!r.location_verified && <div className="warn">지도 핀은 권역 기준 대략 위치입니다. 정확한 위치는 지도앱으로 확인하세요.</div>}
        </dd>
        {r.description && (<><dt>메모</dt><dd>{r.description}</dd></>)}
        {r.tags?.length > 0 && (<><dt>태그</dt><dd>{r.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</dd></>)}
      </dl>

      <div className="links">
        <a href={`https://map.kakao.com/?q=${q}`} target="_blank" rel="noreferrer">카카오맵</a>
        <a href={`https://map.naver.com/p/search/${q}`} target="_blank" rel="noreferrer">네이버지도</a>
        <a href={`https://map.kakao.com/link/to/${encodeURIComponent(r.name)},${r.lat},${r.lng}`} target="_blank" rel="noreferrer">길찾기</a>
        <button onClick={share}>{copied ? "링크 복사됨 ✓" : "공유"}</button>
      </div>

      <section className="reviews">
        <h3>평가 · 댓글 <span className="muted">({reviews.length})</span></h3>
        {purposeCounts.length > 0 && (
          <div className="purpose-bar">{purposeCounts.map(([p, n]) => <span key={p} className="tag">{p} {n}</span>)}</div>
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
          <textarea required maxLength={500} rows={3} placeholder="맛, 분위기, 룸·주차 여부, 접대 적합도 등을 남겨주세요" value={comment} onChange={(e) => setComment(e.target.value)} />
          <div className="row">
            <input type="password" minLength={4} maxLength={30} placeholder="삭제용 비밀번호 (4자+)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="primary" disabled={busy}>{busy ? "등록 중…" : "평가 등록"}</button>
          </div>
          {msg && <p className={msg.kind === "ok" ? "ok" : "err"}>{msg.text}</p>}
        </form>

        {loading ? (
          <p className="muted">불러오는 중…</p>
        ) : reviews.length === 0 ? (
          <p className="empty">아직 평가가 없습니다. 첫 평가를 남겨주세요!</p>
        ) : (
          <ul className="review-list">
            {reviews.map((v) => (
              <li key={v.id}>
                <div className="rv-head">
                  <Stars value={v.rating} />
                  <strong>{v.nickname}</strong>
                  {v.visit_purpose && <span className="tag">{v.visit_purpose}</span>}
                  <span className="muted small">{new Date(v.created_at).toLocaleDateString("ko-KR")}</span>
                  <button className="link small" onClick={() => remove(v.id)}>삭제</button>
                </div>
                <p>{v.comment}</p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
