import type { Restaurant } from "./types";
import { MAX_RATING } from "./config";

/**
 * 평점 신뢰도 보정 (베이지안 평균)
 *   보정 점수 = (C × 사전값 + n × 동료 평균) / (C + n)
 * - C(PRIOR_WEIGHT): 사전값을 '리뷰 몇 개 분량'으로 믿을지. 3이면 리뷰 3개가 쌓여야 동료 평균이 절반 이상 반영됨
 * - 사전값: 카카오맵 평점이 있으면 그것을 0~1로 환산, 없으면 0.55 (기존 추천 기본값과 같음)
 * 예) 동료 리뷰 1개 7점, 카카오 없음 → (3×0.55 + 1×1.0)/4 = 0.66  (보정 전 1.0)
 *     동료 리뷰 8개 평균 6.5, 카카오 4.4 → (3×0.76 + 8×0.93)/11 = 0.88
 */
export const PRIOR_WEIGHT = 3;
export const DEFAULT_PRIOR = 0.55;

/** 카카오 5점 평점 → 0~1 (2.5점 이하는 0.3으로 바닥) */
export function kakaoPrior(kakao: number | string | null | undefined): number | null {
  if (kakao == null) return null;
  const k = Number(kakao);
  if (!(k > 0)) return null;
  return Math.min(1, Math.max(0.3, (k - 2.5) / 2.5));
}

/** 0~1 보정 점수 */
export function ratingScore(r: Pick<Restaurant, "avg_rating" | "review_count" | "kakao_rating">, C = PRIOR_WEIGHT): number {
  const prior = kakaoPrior(r.kakao_rating) ?? DEFAULT_PRIOR;
  const n = r.review_count ?? 0;
  if (!n) return prior;
  const peer = Math.min(1, Math.max(0, r.avg_rating / MAX_RATING));
  return (C * prior + n * peer) / (C + n);
}

/** 7점 만점으로 환산한 보정 점수 (정렬·HOT 기준용, 화면에 보이는 평점은 원래 평균 그대로) */
export const adjustedRating7 = (r: Pick<Restaurant, "avg_rating" | "review_count" | "kakao_rating">) => ratingScore(r) * MAX_RATING;
