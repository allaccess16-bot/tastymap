"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { listRestaurants } from "@/lib/data";
import { MAKER, MAX_RATING, catMeta, priceOf } from "@/lib/config";
import { appLink, placeLink } from "@/lib/site";
import { splitAddress } from "@/lib/addr";
import type { Restaurant } from "@/lib/types";

/** 인쇄용 A4 포스터: /poster (앱 홍보) · /poster?r={id} (가게 추천) */
export default function Poster() {
  const [r, setR] = useState<Restaurant | null>(null);
  const [qr, setQr] = useState("");
  const [url, setUrl] = useState("");
  const [ready, setReady] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [stats, setStats] = useState<{ n: number; avg: number; min: number; zones: number } | null>(null);

  useEffect(() => {
    const fit = () => setZoom(Math.min(1, (window.innerWidth - 8) / 794));
    fit(); window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => {
    const id = new URLSearchParams(location.search).get("r");
    (async () => {
      let place: Restaurant | null = null;
      const all = await listRestaurants().catch(() => [] as Restaurant[]);
      if (id) place = all.find((x) => x.id === id) ?? null;
      const d = all.map((x) => x.drive_min).filter((v): v is number => v != null);
      if (all.length) setStats({ n: all.length, avg: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : 0, min: d.length ? Math.min(...d) : 0, zones: new Set(all.map((x) => x.category)).size });
      const link = place ? placeLink(place.id, "poster") : appLink("poster");
      setR(place); setUrl(link.replace(/^https?:\/\//, "").replace(/\/?\?from=poster$/, ""));
      setQr(await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: "#26211d", light: "#ffffff" } }));
      setReady(true);
    })();
    document.title = "청라 맛집 가이드맵 포스터";
  }, []);

  const m = r ? catMeta(r.category) : null;
  const p = r ? priceOf(r.price_level) : null;

  return (
    <div className="poster-wrap">
      <div className="poster-tools">
        <button className="btn primary" onClick={() => window.print()} disabled={!ready}>🖨️ 인쇄 / PDF 저장</button>
        <a className="btn" href="/">← 지도로</a>
        <span className="hint">A4 세로 · 여백 없음으로 인쇄하세요. 엘리베이터·구내식당·탕비실 게시용</span>
      </div>
      {!r ? (
        <article className="poster promo" style={{ ["--z" as any]: zoom }}>
          <header className="pr-top">
            <img src="/hana-logo.svg" alt="하나금융그룹" />
            <span>청라 HQ 임직원 전용</span>
          </header>

          <section className="pr-hero">
            <p className="pr-kicker">오늘 점심, 아직도 고민 중이세요?</p>
            <h1>청라 맛집<br /><span>가이드맵</span></h1>
            <p className="pr-lead">HQ 반경 10km 맛집을 <b>동료들의 별점과 리뷰</b>로 함께 만드는 우리 회사 맛집 지도</p>
          </section>

          <section className="pr-body">
            <ul className="pr-features">
              <li><span>🎰</span><div><b>점심·저녁 메뉴 뽑기</b><small>예산·자리만 고르면 평점 높은 곳으로 골라줘요</small></div></li>
              <li><span>🚗</span><div><b>점심시간 차량 이동시간</b><small>카카오내비 11:30~13:00 예측 · 내비용 주소 복사</small></div></li>
              <li><span>⭐</span><div><b>동료 7점 별점 + 사진 리뷰</b><small>카카오맵 평점도 함께 참고</small></div></li>
              <li><span>👑</span><div><b>회식·접대·감사 대응 장소</b><small>룸·단체·VIP 추천 필터</small></div></li>
              <li><span>📤</span><div><b>카톡으로 바로 공유</b><small>“오늘 여기 어때요?” 링크 한 번에</small></div></li>
            </ul>
            <figure className="pr-phone"><img src="/poster-phone.jpg" alt="청라 맛집 가이드맵 화면" /></figure>
          </section>

          {stats && (
            <section className="pr-stats">
              <div><b>{stats.n}<small>곳</small></b><span>등록된 맛집</span></div>
              <div><b>{stats.avg}<small>분</small></b><span>점심 차량 평균</span></div>
              <div><b>{stats.zones}<small>종</small></b><span>음식 카테고리</span></div>
            </section>
          )}

          <section className="pr-qr">
            <div className="pr-qr-code" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="pr-qr-text">
              <b>📱 카메라로 스캔하면 바로 열려요</b>
              <span>가본 맛집에 리뷰 하나씩 남겨주세요 🙏<br />홈 화면에 추가하면 앱처럼 쓸 수 있어요</span>
              <code>{url}</code>
            </div>
          </section>

          <footer className="pr-foot">{MAKER}</footer>
        </article>
      ) : (
      <article className="poster" style={{ ["--z" as any]: zoom }}>
          <header className="poster-top">
            <img src="/hana-logo.svg" alt="하나금융그룹" />
            <span>청라 HQ 임직원 전용 맛집 지도</span>
          </header>
  
          {r && m ? (
            <section className="poster-hero">
              <div className="poster-kicker">동료가 추천하는 맛집</div>
              <div className="poster-place">
                <span className="poster-emoji" style={{ background: `color-mix(in srgb, ${m.color} 18%, white)` }}>{m.emoji}</span>
                <h1>{r.name}</h1>
              </div>
              <p className="poster-sub">{[r.category, r.subcategory, p ? `1인 ${p.range}` : null].filter(Boolean).join(" · ")}</p>
              <ul className="poster-facts">
                {r.review_count > 0 && <li>⭐ 동료 평점 <b>{r.avg_rating.toFixed(1)}</b>/{MAX_RATING} · 리뷰 {r.review_count}개</li>}
                {r.drive_min != null && <li>🚗 HQ에서 점심 차로 <b>{r.drive_min}분</b></li>}
                {r.address && <li>📍 {splitAddress(r.address).navi}</li>}
              </ul>
            </section>
          ) : (
            <section className="poster-hero">
              <div className="poster-kicker">오늘 점심 뭐 먹지?</div>
              <h1 className="poster-title">청라 맛집<br /><span>가이드맵</span></h1>
              <ul className="poster-features">
                <li><span>🎰</span><div><b>점심·저녁 메뉴 뽑기</b><small>예산·인원만 고르면 골라줘요</small></div></li>
                <li><span>⭐</span><div><b>동료 별점·리뷰</b><small>실제로 가본 사람들의 7점 평가</small></div></li>
                <li><span>🚗</span><div><b>점심 차량 시간·내비 주소</b><small>주소 복사 한 번이면 출발</small></div></li>
                <li><span>👑</span><div><b>회식·접대 장소 찾기</b><small>룸·단체·VIP 추천 필터</small></div></li>
              </ul>
            </section>
          )}
  
          <section className="poster-qr">
            <div className="poster-qr-code" dangerouslySetInnerHTML={{ __html: qr }} />
            <div className="poster-qr-text">
              <b>📱 휴대폰 카메라로 스캔!</b>
              <span>{r ? "지도와 상세 정보가 바로 열려요" : "가본 맛집에 리뷰 하나씩 남겨주세요"}</span>
              <code>{url}</code>
            </div>
          </section>
  
          <footer className="poster-foot">{MAKER}</footer>
        </article>
      )}
    </div>
  );
}
