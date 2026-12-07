"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { listHot, listRestaurants, menuCounts, type MenuCount } from "@/lib/data";
import { computeHot } from "@/lib/hot";
import { shuttleWalk } from "@/lib/shuttle";
import { MAX_RATING, catMeta, priceOf } from "@/lib/config";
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
  const [hot3, setHot3] = useState<{ name: string; cat: string; why: string }[]>([]);
  const [stats, setStats] = useState<{ n: number; avg: number; menus: number; menuShops: number; shuttle: number } | null>(null);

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
      const hot = computeHot(all, await listHot());
      setHot3(all.filter((x) => hot.has(x.id)).sort((a, b) => hot.get(a.id)!.rank - hot.get(b.id)!.rank).slice(0, 3)
        .map((x) => ({ name: x.name.replace(/\s+(청라|인천|루원).*$/, ""), cat: x.subcategory || x.category, why: hot.get(x.id)!.reasons[0] ?? "" })));
      const mc = await menuCounts().catch(() => new Map<string, MenuCount>());
      const menus = [...mc.values()].reduce((a, c) => a + c.items, 0);
      const menuShops = [...mc.values()].filter((c) => c.items > 0 || c.photos > 0).length;
      if (all.length) setStats({
        n: all.length, avg: d.length ? Math.round(d.reduce((a, b) => a + b, 0) / d.length) : 0,
        menus: Math.floor(menus / 100) * 100, menuShops, shuttle: all.filter((x) => shuttleWalk(x.lat, x.lng)).length,
      });
      const link = place ? placeLink(place.id, "poster") : appLink("poster");
      setR(place); setUrl(link.replace(/^https?:\/\//, "").replace(/\/?\?from=poster$/, ""));
      setQr(await QRCode.toString(link, { type: "svg", margin: 0, errorCorrectionLevel: "M", color: { dark: place ? "#26211d" : "#0c3b33", light: place ? "#ffffff" : "#fbf7ef" } }));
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
        <article className="poster lx" style={{ ["--z" as any]: zoom }}>
          <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+KR:wght@500;700;900&display=swap" />
          <section className="lx-hero">
            <header className="lx-top">
              <img src="/hana-logo-white.svg" alt="하나금융그룹" />
              <span>청라 HQ 전 관계사 임직원</span>
            </header>
            <p className="lx-kicker">CHEONGNA GOURMET GUIDE</p>
            <h1 className="lx-title">청라 맛집<br /><em>가이드맵</em></h1>
            <p className="lx-lead">HQ 반경 10km, 동료들이 직접 다녀와<br />별점·리뷰·메뉴판으로 검증한 우리만의 미식 지도</p>
            {stats && (
              <dl className="lx-stats">
                <div><dt>{stats.n}</dt><dd>엄선 맛집</dd></div>
                <div><dt>{stats.menus.toLocaleString()}<small>+</small></dt><dd>메뉴·가격</dd></div>
                <div><dt>{stats.shuttle}</dt><dd>셔틀 도보권</dd></div>
                <div><dt>{stats.avg}<small>분</small></dt><dd>점심 차량 평균</dd></div>
              </dl>
            )}
            <figure className="lx-phone"><img src="/poster-phone.jpg" alt="청라 맛집 가이드맵 앱 화면" /></figure>
          </section>

          <section className="lx-body">
            <div className="lx-main">
            <p className="lx-sec">WHAT YOU CAN DO</p>
            <ol className="lx-feat">
              <li><i>01</i><div><b>오늘 뭐 먹지? 추천</b><small>예산·인원·목적만 고르면 평점 높은 곳을 골라드려요</small></div></li>
              <li><i>02</i><div><b>지금 뜨는 곳 HOT</b><small>조회·리뷰로 매일 바뀌는 사내 인기 순위</small></div></li>
              <li><i>03</i><div><b>메뉴판·가격 미리 보기</b><small>{stats ? `${stats.menuShops}곳 메뉴` : "가게별 메뉴"}와 가격을 방문 전에 확인</small></div></li>
              <li><i>04</i><div><b>점심 셔틀 연계</b><small>시간표·다음 차와 정류장 근처 맛집까지</small></div></li>
              <li><i>05</i><div><b>점심시간 차량 이동시간</b><small>카카오내비 점심시간 예측, 내비 주소 원터치 복사</small></div></li>
              <li><i>06</i><div><b>구역별 탐색</b><small>구역을 누르면 그 동네 맛집만 모아 보기</small></div></li>
              <li><i>07</i><div><b>회식·접대·VIP 장소</b><small>룸·단체 필터와 동료 7점 별점·사진 리뷰</small></div></li>
              <li><i>08</i><div><b>카톡 공유 · 앱처럼 쓰기</b><small>링크로 바로 공유, 홈 화면에 추가</small></div></li>
            </ol>
            </div>
            <aside className="lx-side">
              <div className="lx-card bus">
                <p className="lx-sec">LUNCH SHUTTLE</p>
                <b>평일 점심 셔틀</b>
                <dl>
                  <div><dt>HQ 출발</dt><dd>11:30 – 12:00</dd></div>
                  <div><dt>HQ 복귀</dt><dd>12:20 – 12:50</dd></div>
                </dl>
                <small>10분 간격 · 남광하우스토리 · 청라1복지센터<br />앱에서 다음 차와 정류장 근처 맛집 확인</small>
              </div>
              {hot3.length > 0 && (
                <div className="lx-card hot">
                  <p className="lx-sec">THIS WEEK&apos;S HOT</p>
                  <ol>{hot3.map((h, i) => <li key={h.name}><i>{i + 1}</i><div><b>{h.name}</b><small>{h.cat}</small></div></li>)}</ol>
                </div>
              )}
            </aside>
          </section>

          <section className="lx-qr">
            <div className="lx-qr-code"><div dangerouslySetInnerHTML={{ __html: qr }} /></div>
            <div className="lx-qr-text">
              <p className="lx-sec light">SCAN &amp; TASTE</p>
              <b>휴대폰 카메라로 스캔하세요</b>
              <span>로그인 없이 바로 열려요. 다녀온 맛집에 남긴 리뷰 한 줄이<br />동료의 내일 점심을 바꿉니다.</span>
              <code>{url}</code>
            </div>
          </section>
          <footer className="lx-foot">하나금융그룹 청라 HQ · 맛집 정보는 공개 자료와 동료 제보 기반이며 광고·협찬이 없습니다</footer>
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
  
        </article>
      )}
    </div>
  );
}
