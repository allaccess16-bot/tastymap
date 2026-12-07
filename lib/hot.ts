import type { Restaurant } from "./types";
import { adjustedRating7 } from "./rating";

export type HotStat = { restaurant_id: string; views7: number; reviews14: number };
export type HotInfo = { score: number; reasons: string[]; views7: number; reviews14: number; rank: number };

/** 🔥 HOT 기준: 최근 7일 상세 조회 + 최근 14일 리뷰 + 카카오 랭킹 + 높은 평점 → 상위 8곳(점수 5 이상) */
export const HOT_RULES = [
  "최근 7일 가게 상세를 본 동료 수(같은 사람은 하루 1회만) 1명당 1점",
  "최근 14일 리뷰 1개당 4점",
  "카카오맵 길찾기 랭킹 수록 6점",
  "동료 평점 보정값 5.5 이상(리뷰 2개 이상, 리뷰가 적으면 카카오 평점 쪽으로 보정) 4점",
  "카카오맵 평점 4.3 이상(리뷰 50개 이상) 3점",
  "합계 5점 이상 중 상위 8곳",
];

export function computeHot(items: Restaurant[], stats: HotStat[]): Map<string, HotInfo> {
  const by = new Map(stats.map((s) => [s.restaurant_id, s]));
  const scored = items.map((r) => {
    const s = by.get(r.id); const v = s?.views7 ?? 0; const rv = s?.reviews14 ?? 0;
    const reasons: string[] = []; let score = v + rv * 4;
    if (v >= 3) reasons.push(`최근 7일 조회 ${v}회`);
    if (rv > 0) reasons.push(`새 리뷰 ${rv}개`);
    if (r.tags?.includes("카카오 랭킹")) { score += 6; reasons.push("카카오 랭킹"); }
    if (r.review_count >= 2 && adjustedRating7(r) >= 5.5) { score += 4; reasons.push(`동료 평점 ${r.avg_rating.toFixed(1)}`); }
    if (r.kakao_rating != null && Number(r.kakao_rating) >= 4.3 && (r.kakao_review_count ?? 0) >= 50) { score += 3; reasons.push(`카카오 ${Number(r.kakao_rating).toFixed(1)}`); }
    if (!reasons.length && v > 0) reasons.push(`최근 7일 조회 ${v}회`);
    return { id: r.id, score, reasons, views7: v, reviews14: rv };
  }).filter((x) => x.score >= 5).sort((a, b) => b.score - a.score).slice(0, 8);
  return new Map(scored.map((x, i) => [x.id, { score: x.score, reasons: x.reasons, views7: x.views7, reviews14: x.reviews14, rank: i + 1 }]));
}

/** 출처 표기 → 검색 링크 (가게 이름으로 해당 사이트 검색) */
export function sourceLinks(name: string, source: string | null) {
  const q = encodeURIComponent(name);
  const tokens = (source ?? "").split(/,\s*/).map((t) => t.trim()).filter(Boolean);
  return tokens.map((t) => {
    const url = /다이닝코드/.test(t) ? `https://www.diningcode.com/list.dc?query=${q}`
      : /식신/.test(t) ? `https://www.siksinhot.com/search?keywords=${q}`
      : /카카오맵|카카오 랭킹/.test(t) ? `https://map.kakao.com/?q=${q}`
      : /블로그|후기/.test(t) ? `https://search.naver.com/search.naver?where=blog&query=${encodeURIComponent(name + " 청라")}`
      : /테이블링/.test(t) ? `https://www.google.com/search?q=${encodeURIComponent("테이블링 " + name)}`
      : /polle/.test(t) ? `https://www.google.com/search?q=${encodeURIComponent("polle " + name)}`
      : /당근|daangn/.test(t) ? `https://www.daangn.com/kr/local-profile/?search=${q}`
      : /trip\.com|트립/.test(t) ? `https://www.google.com/search?q=${encodeURIComponent("trip.com " + name)}`
      : null;
    return { label: t, url };
  });
}
