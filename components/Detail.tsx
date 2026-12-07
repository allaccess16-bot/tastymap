"use client";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { addReview, adminClearReviewPhoto, adminDeleteReview, adminUpdateReview, deleteReview, isDemo, listReviews, setPhotoIfEmpty, uploadPhoto } from "@/lib/data";
import { AREAS, MAX_RATING, PURPOSES, catMeta, priceOf } from "@/lib/config";
import { formatKm, fromHq } from "@/lib/geo";
import { splitAddress } from "@/lib/addr";
import { estimateLunchMin, osrmRoute } from "@/lib/drive";
import type { Restaurant, Review } from "@/lib/types";
import { Score, StarInput, Stars } from "./Stars";
import { track } from "@/lib/track";
import { illustOf } from "@/lib/illust";
import Menu from "./Menu";
import { shuttleWalk, timesAt, type StopId } from "@/lib/shuttle";
import { sourceLinks } from "@/lib/hot";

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

/** 차량 이동시간: DB 값이 없으면 도로 경로로 즉석 추정 (저장하지 않음) */
function useDrive(r: Restaurant) {
  const [live, setLive] = useState<{ min: number; km: number } | null>(null);
  useEffect(() => {
    setLive(null);
    if (r.drive_min != null) return;
    let alive = true;
    osrmRoute(r.lat, r.lng).then((o) => alive && setLive({ min: estimateLunchMin(o.freeMin), km: o.km })).catch(() => {});
    return () => { alive = false; };
  }, [r.id, r.drive_min, r.lat, r.lng]);
  if (r.drive_min != null) return { min: r.drive_min, km: r.drive_km, source: r.drive_source ?? "estimate" };
  if (live) return { min: live.min, km: live.km, source: "estimate" as const };
  return null;
}

function ReviewEditor({ v, onDone }: { v: Review; onDone: (changed: boolean) => void }) {
  const [rating, setRating] = useState(v.rating);
  const [nickname, setNickname] = useState(v.nickname);
  const [comment, setComment] = useState(v.comment);
  const [purpose, setPurpose] = useState(v.visit_purpose ?? "");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true); setErr("");
    try { await adminUpdateReview(v.id, { rating, nickname: nickname.trim(), comment: comment.trim(), visit_purpose: purpose || null }); onDone(true); }
    catch (e: any) { setErr(e.message); setBusy(false); }
  };
  return (
    <div className="rv-edit">
      <StarInput value={rating} onChange={setRating} />
      <div className="row">
        <input maxLength={20} value={nickname} onChange={(e) => setNickname(e.target.value)} aria-label="닉네임" />
        <select value={purpose} onChange={(e) => setPurpose(e.target.value)} aria-label="방문 목적">
          <option value="">방문 목적 없음</option>
          {PURPOSES.map((p) => <option key={p}>{p}</option>)}
        </select>
      </div>
      <textarea rows={3} maxLength={500} value={comment} onChange={(e) => setComment(e.target.value)} aria-label="리뷰 내용" />
      {err && <p className="err">{err}</p>}
      <div className="row end">
        <button className="btn sm ghost" onClick={() => onDone(false)}>취소</button>
        <button className="btn sm primary" disabled={busy || !comment.trim() || !nickname.trim()} onClick={save}>{busy ? "저장 중…" : "저장"}</button>
      </div>
    </div>
  );
}

export default function Detail({ r, no, isAdmin, onBack, onChanged, onEdit, onShare, hot, onSources, onShowStop }: {
  r: Restaurant; no?: number; isAdmin: boolean; onBack: () => void; onChanged: () => void; onEdit: () => void; onShare: () => void; hot?: import("@/lib/hot").HotInfo | null; onSources?: () => void; onShowStop?: (id: StopId) => void;
}) {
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
  const [editing, setEditing] = useState<string | null>(null);
  const drive = useDrive(r);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [rvFile, setRvFile] = useState<File | null>(null);
  const [rvPreview, setRvPreview] = useState<string | null>(null);
  const [lightbox, setLightbox] = useState<string | null>(null);
  const pickReviewPhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    if (!f.type.startsWith("image/")) return setMsg({ kind: "err", text: "이미지 파일만 올릴 수 있어요." });
    if (rvPreview) URL.revokeObjectURL(rvPreview);
    setRvFile(f); setRvPreview(URL.createObjectURL(f));
  };
  const clearReviewPhoto = () => { if (rvPreview) URL.revokeObjectURL(rvPreview); setRvFile(null); setRvPreview(null); };
  const [photoMsg, setPhotoMsg] = useState("");

  const onPhoto = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setPhotoBusy(true); setPhotoMsg("");
    try {
      const { url, thumb } = await uploadPhoto(file);
      const ok = await setPhotoIfEmpty(r.id, url, thumb, nickname.trim() || "익명");
      setPhotoMsg(ok ? "대표사진이 등록됐어요. 고마워요!" : "그새 다른 분이 사진을 올렸어요.");
      onChanged();
    } catch (err: any) { setPhotoMsg(err.message); } finally { setPhotoBusy(false); }
  };

  /** 지금 보고 있는 가게 — 늦게 도착한 이전 가게의 응답을 버리는 데 사용 */
  const current = useRef(r.id);
  current.current = r.id;
  const load = (id = r.id) => {
    setLoading(true);
    listReviews(id)
      .then((list) => { if (current.current === id) setReviews(list); })
      .catch((e) => { if (current.current === id) setMsg({ kind: "err", text: e.message }); })
      .finally(() => { if (current.current === id) setLoading(false); });
  };
  useEffect(() => {
    // 가게가 바뀌면 이전 가게의 리뷰·작성 중이던 내용·사진 미리보기를 모두 비움 (다른 가게에 잘못 등록되지 않게)
    setReviews([]);
    setRating(0); setComment(""); setPurpose(""); setPassword("");
    setRvFile(null); setRvPreview((u) => { if (u) URL.revokeObjectURL(u); return null; });
    setPhotoMsg(""); setLightbox(null); setCopied(null);
    load(r.id);
    setMsg(null);
    setEditing(null);
    try { setNickname(localStorage.getItem(NICK_KEY) ?? ""); } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r.id]);
  // 화면을 떠날 때 사진 미리보기 메모리 해제
  const previewRef = useRef<string | null>(null);
  previewRef.current = rvPreview;
  useEffect(() => () => { if (previewRef.current) URL.revokeObjectURL(previewRef.current); }, []);

  const flash = (key: string) => { setCopied(key); setTimeout(() => setCopied(null), 1600); };
  const copy = async (key: string, text: string) => { if (await copyText(text)) flash(key); };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rating) return setMsg({ kind: "err", text: "별점을 선택해 주세요." });
    if (password.length < 4) return setMsg({ kind: "err", text: "삭제용 비밀번호를 4자 이상 입력해 주세요." });
    setBusy(true);
    setMsg(null);
    const id = r.id;
    try {
      const photo = rvFile ? await uploadPhoto(rvFile) : null;
      await addReview({ restaurant_id: id, nickname: nickname.trim(), rating, comment: comment.trim(), visit_purpose: purpose || null, password,
        photo_url: photo?.url ?? null, photo_thumb_url: photo?.thumb ?? null });
      try { localStorage.setItem(NICK_KEY, nickname.trim()); } catch {}
      setRating(0); setComment(""); setPurpose(""); setPassword(""); clearReviewPhoto();
      track("review", id);
      if (current.current === id) setMsg({ kind: "ok", text: "리뷰가 등록되었어요. 고마워요!" });
      load(id);
      onChanged();
    } catch (err: any) {
      setMsg({ kind: "err", text: err.message ?? "등록 실패" });
    } finally {
      setBusy(false);
    }
  };

  const remove = async (v: Review) => {
    try {
      if (isAdmin) {
        if (!confirm(`${v.nickname}님의 리뷰를 삭제할까요?`)) return;
        await adminDeleteReview(v.id);
      } else {
        const pw = prompt("작성할 때 입력한 비밀번호를 입력하세요");
        if (!pw) return;
        if (!(await deleteReview(v.id, pw))) return alert("비밀번호가 일치하지 않습니다.");
      }
      load();
      onChanged();
    } catch (e: any) {
      alert(e.message);
    }
  };



  const meta = catMeta(r.category);
  const price = priceOf(r.price_level);
  const zone = AREAS[r.area as keyof typeof AREAS];
  const split = r.address ? splitAddress(r.address) : null;
  const extra = [split?.extra, r.address_detail].filter(Boolean).join(" · ");
  const q = encodeURIComponent(split ? `${r.name} ${split.navi}` : `${r.name} 청라`);
  const dist = fromHq(r.lat, r.lng);
  const hist = [7, 6, 5, 4, 3, 2, 1].map((n) => [n, reviews.filter((v) => v.rating === n).length] as const);
  const maxCount = Math.max(1, ...hist.map(([, c]) => c));

  return (
    <div className="detail">
      <div className="detail-top">
        <button className="back" onClick={onBack}>← 목록</button>
        <span className="detail-top-actions">
          {isAdmin && <button className="btn sm admin-btn" onClick={onEdit}>✏️ 수정</button>}
          <button className="btn sm" onClick={onShare}>📤 공유</button>
        </span>
      </div>

      {r.photo_url ? (
        <figure className="hero-photo">
          <img src={r.photo_url} alt={`${r.name} 대표사진`} loading="lazy" onClick={() => setLightbox(r.photo_url)} />
          {r.photo_by && <figcaption>📷 {r.photo_by}</figcaption>}
        </figure>
      ) : (
        <label className={`hero-illust${photoBusy ? " busy" : ""}${isDemo ? " static" : ""}`} style={{ ["--c" as any]: meta.color }}>
          {!isDemo && <input type="file" accept="image/*" onChange={onPhoto} disabled={photoBusy} hidden />}
          <span className="hi-pattern" />
          <img src={illustOf(r)} alt="" />
          <span className="hi-cap">
            <b>{photoBusy ? "사진 올리는 중…" : "아직 사진이 없어요"}</b>
            {!isDemo && <small>다녀오셨다면 눌러서 첫 사진을 올려주세요 📷</small>}
          </span>
          <em>일러스트</em>
        </label>
      )}
      <header className="hero" style={{ ["--c" as any]: meta.color }}>
        <span className={`hero-icon${r.photo_thumb_url ? "" : " illust"}`}><img src={r.photo_thumb_url ?? illustOf(r)} alt="" /></span>
        <div className="hero-body">
          <div className="hero-kicker">
            {no != null && <span className="no">No.{no}</span>}
            {zone && zone.label !== "기타" && <span>{zone.emoji} {zone.label}</span>}
          </div>
          <h2>{r.name}</h2>
          <div className="chips-row">
            <span className="chip solid">{r.category}</span>
            {r.subcategory && r.subcategory !== r.category && <span className="chip">{r.subcategory}</span>}
            {price && <span className="chip">{price.label} · {price.range}</span>}
          </div>
        </div>
      </header>
      {photoMsg && <p className="hint">{photoMsg}</p>}

      <div className="stats">
        <div className="stat">
          <span className="stat-label">동료 평점</span>
          <Score r={r} />
          <span className="stat-sub">{r.review_count ? `리뷰 ${r.review_count}개` : "아직 없음"}</span>
        </div>
        <div className="stat">
          <span className="stat-label">카카오맵</span>
          {r.kakao_rating != null ? (
            <span className="score kakao"><b>{Number(r.kakao_rating).toFixed(1)}</b><small>/5</small></span>
          ) : <span className="score none">—</span>}
          <span className="stat-sub">
            {r.kakao_rating != null
              ? `${r.kakao_review_count != null ? `리뷰 ${r.kakao_review_count.toLocaleString()} · ` : ""}${r.kakao_checked_at ? r.kakao_checked_at.slice(2).replaceAll("-", ".") + " 기준" : ""}`
              : <a href={r.kakao_place_url ?? `https://map.kakao.com/?q=${q}`} target="_blank" rel="noreferrer">카카오맵 보기</a>}
          </span>
        </div>
        <div className="stat">
          <span className="stat-label">점심 차량</span>
          {drive ? <span className="score drive"><b>{drive.min}</b><small>분</small></span> : <span className="score none">…</span>}
          <span className="stat-sub">{drive ? `${drive.km ?? "-"}km · ${drive.source === "kakao" ? "카카오 예측" : "추정"}` : "계산 중"}</span>
        </div>
      </div>
      <p className="hint tight">🚗 HQ 출발, 평일 11:30~13:00 교통 기준 · 직선거리 {formatKm(dist)}{drive?.source !== "kakao" ? " · 추정치는 도로 경로에 점심 혼잡을 가정해 보정한 값" : ""}</p>

      {hot && (
        <div className="hot-banner">
          <span className="hot-banner-fire">🔥</span>
          <span><b>지금 뜨는 곳 {hot.rank}위</b><small>{hot.reasons.join(" · ")}</small></span>
        </div>
      )}
      <div className="badges">
        {r.tags?.includes("카카오 랭킹") && <span className="badge rank">🏆 카카오 랭킹</span>}
        {r.meal_times?.includes("lunch") && <span className="badge">☀️ 점심</span>}
        {r.meal_times?.includes("dinner") && <span className="badge">🌙 저녁</span>}
        {r.good_for_vip && <span className="badge vip">👑 접대·VIP</span>}
        {r.has_private_room && <span className="badge">🚪 룸</span>}
        {r.good_for_group && <span className="badge">👥 단체</span>}
        {r.vip_votes > 0 && <span className="badge vip">접대·감사 방문 {r.vip_votes}회</span>}
      </div>

      <section className="navi">
        <div className="navi-head"><span>🚗 내비 입력용 주소</span>{r.parking && <span className="navi-park">🅿️ {r.parking}</span>}</div>
        {split ? (
          <>
            <div className="navi-addr">{split.navi}</div>
            {extra && <div className="navi-detail">🏢 {extra}</div>}
            {r.jibun_address && <div className="navi-jibun">지번 {r.jibun_address}</div>}
            <div className="navi-actions">
              <button className="btn primary" onClick={() => copy("addr", split.navi)}>{copied === "addr" ? "✓ 복사됨" : "도로명 주소 복사"}</button>
              <button className="btn" onClick={() => copy("name", r.name)}>{copied === "name" ? "✓ 복사됨" : "상호명 복사"}</button>
            </div>
          </>
        ) : (
          <>
            {r.jibun_address && <div className="navi-addr">{r.jibun_address}</div>}
            <div className="navi-missing">{r.jibun_address ? <>도로명 주소는 아직 확인되지 않았어요. 위 <b>지번 주소</b>나 <b>상호명</b>으로 내비에서 검색하세요.</> : <>정확한 주소가 아직 확인되지 않았어요. {r.address_note ?? ""} 내비에서 <b>상호명</b>으로 검색해 주세요.</>}</div>
            <div className="navi-actions">
              <button className="btn primary" onClick={() => copy("name", `${r.name} 청라`)}>{copied === "name" ? "✓ 복사됨" : "검색어 복사"}</button>
              {r.jibun_address && <button className="btn" onClick={() => copy("jibun", r.jibun_address!)}>{copied === "jibun" ? "✓ 복사됨" : "지번 복사"}</button>}
            </div>
          </>
        )}
      </section>

      {(() => {
        const sw = shuttleWalk(r.lat, r.lng);
        if (!sw) return null;
        const t = timesAt(sw.stop.id);
        return (
          <div className="shuttle-tip">
            <span className="shuttle-ico" aria-hidden="true">🚌</span>
            <div>
              <b>점심 셔틀로 갈 수 있어요</b>
              <small><button className="link" onClick={() => onShowStop?.(sw.stop.id)}>{sw.stop.name} 정류장</button>에서 도보 약 {sw.walk}분 ({Math.round(sw.m / 10) * 10}m)</small>
              <small>도착 {t.out[0]}~{t.out[t.out.length - 1]} · 복귀 {t.in[0]}~{t.in[t.in.length - 1]}{sw.stop.id === "nk" ? " (건너편)" : ""}</small>
            </div>
          </div>
        );
      })()}

      <dl className="info">
        {price && (<><dt>금액대</dt><dd>1인 {price.range} <span className="muted">· {price.name}</span></dd></>)}
        {r.hours && (<><dt>영업</dt><dd>{r.hours}</dd></>)}
        {r.phone && (<><dt>전화</dt><dd><a href={`tel:${r.phone}`}>{r.phone}</a></dd></>)}
        {r.description && (<><dt>메모</dt><dd>{r.description}</dd></>)}
        {r.tags?.length > 0 && (<><dt>태그</dt><dd>{r.tags.map((t) => <span key={t} className="tag">#{t}</span>)}</dd></>)}
        <dt>출처</dt>
        <dd className="src-dd">
          {r.source
            ? sourceLinks(r.name, r.source).map((l) => l.url
              ? <a key={l.label} className="src-chip" href={l.url} target="_blank" rel="noreferrer">{l.label} ↗</a>
              : <span key={l.label} className="src-chip">{l.label}</span>)
            : <span className="src-chip">동료 추천{r.created_by && r.created_by !== "seed" ? ` · ${r.created_by}` : ""} (관리자 승인)</span>}
          {r.kakao_checked_at && <span className="muted small"> · 카카오 평점 {r.kakao_checked_at.slice(2).replaceAll("-", ".")} 확인</span>}
          {onSources && <button className="link small" onClick={onSources}>선정 기준</button>}
        </dd>
      </dl>
      <p className="hint">{!r.location_verified && "지도 핀은 대략 위치일 수 있어요. "}영업시간·전화번호는 바뀔 수 있으니 방문 전 확인하세요.</p>

      <div className="links">
        <a className="btn" href={r.kakao_place_url ?? `https://map.kakao.com/?q=${q}`} target="_blank" rel="noreferrer">카카오맵</a>
        <a className="btn" href={`https://map.naver.com/p/search/${q}`} target="_blank" rel="noreferrer">네이버지도</a>
        <button className="btn primary" onClick={onShare}>📤 친구에게 공유</button>
      </div>

      <Menu r={r} isAdmin={isAdmin} onZoom={setLightbox} />

      <section className="reviews" data-restaurant={r.id}>
        <h3>리뷰 <span className="muted">{reviews.length}</span></h3>

        {reviews.length > 0 && (
          <div className="rdist">
            <div className="rdist-score"><Score r={r} /><Stars value={r.avg_rating} size={11} /></div>
            <div className="rdist-bars">
              {hist.map(([n, c]) => (
                <div key={n} className="rdist-row"><span>{n}</span><i><b style={{ width: `${(c / maxCount) * 100}%` }} /></i><span className="muted">{c}</span></div>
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
          {!isDemo && (
            <div className="rv-photo-pick">
              {rvPreview ? (
                <span className="rv-photo-preview">
                  <img src={rvPreview} alt="첨부할 사진" />
                  <button type="button" onClick={clearReviewPhoto} aria-label="사진 빼기">✕</button>
                </span>
              ) : (
                <label className="btn sm">
                  <input type="file" accept="image/*" hidden onChange={pickReviewPhoto} />📷 사진 첨부
                </label>
              )}
              <span className="hint">{rvPreview ? "등록할 때 함께 올라가요" : "음식 사진 1장 (선택)"}{!r.photo_url ? " · 첫 사진은 가게 대표사진이 돼요" : ""}</span>
            </div>
          )}
          <div className="row">
            <input type="password" minLength={4} maxLength={30} placeholder="삭제용 비밀번호 (4자+)" value={password} onChange={(e) => setPassword(e.target.value)} />
            <button className="btn accent" disabled={busy}>{busy ? (rvFile ? "사진 올리는 중…" : "등록 중…") : "등록"}</button>
          </div>
          {msg && <p className={msg.kind === "ok" ? "ok" : "err"}>{msg.text}</p>}
        </form>

        {loading ? (
          <p className="muted pad-sm">불러오는 중…</p>
        ) : reviews.length === 0 ? (
          <p className="empty">아직 리뷰가 없어요. 첫 번째 리뷰어가 되어주세요.</p>
        ) : (
          <ul className="review-list">
            {reviews.map((v) => (
              <li key={v.id}>
                {editing === v.id ? (
                  <ReviewEditor v={v} onDone={(changed) => { setEditing(null); if (changed) { load(); onChanged(); } }} />
                ) : (
                  <>
                    <div className="rv-head">
                      <span className="rv-score">{v.rating}<small>/{MAX_RATING}</small></span>
                      <strong>{v.nickname}</strong>
                      {v.visit_purpose && <span className="tag">{v.visit_purpose}</span>}
                      <span className="muted small">{new Date(v.created_at).toLocaleDateString("ko-KR")}</span>
                      <span className="rv-actions">
                        {isAdmin && <button className="link small" onClick={() => setEditing(v.id)}>수정</button>}
                        <button className="link small" onClick={() => remove(v)}>삭제</button>
                      </span>
                    </div>
                    <p>{v.comment}</p>
                    {v.photo_thumb_url && v.photo_url && (
                      <div className="rv-photo">
                        <button type="button" onClick={() => setLightbox(v.photo_url!)} aria-label="사진 크게 보기">
                          <img src={v.photo_thumb_url} alt={`${v.nickname}님 사진`} loading="lazy" />
                        </button>
                        {isAdmin && <button className="link small" onClick={async () => {
                          if (!confirm("이 리뷰의 사진만 내릴까요?")) return;
                          try { await adminClearReviewPhoto(v.id); load(); } catch (e: any) { alert(e.message); }
                        }}>사진 내리기</button>}
                      </div>
                    )}
                  </>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
      {lightbox && createPortal(
        <div className="lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label="사진">
          <img src={lightbox} alt="" />
          <button className="modal-x" aria-label="닫기">✕</button>
        </div>, document.body
      )}
    </div>
  );
}
