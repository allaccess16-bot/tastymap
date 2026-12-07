import { describe, expect, it } from "vitest";
import { DEFAULT_PRIOR, adjustedRating7, kakaoPrior, ratingScore } from "@/lib/rating";

const r = (avg: number, n: number, kakao: number | null = null) => ({ avg_rating: avg, review_count: n, kakao_rating: kakao });

describe("평점 보정(베이지안)", () => {
  it("카카오 평점 환산: 2.5 이하는 0.3 바닥, 5.0은 1", () => {
    expect(kakaoPrior(5)).toBe(1);
    expect(kakaoPrior(2)).toBe(0.3);
    expect(kakaoPrior(3.75)).toBeCloseTo(0.5);
    expect(kakaoPrior(null)).toBeNull();
    expect(kakaoPrior(0)).toBeNull();
    expect(kakaoPrior("4.4")).toBeCloseTo(0.76);
  });
  it("리뷰가 없으면 사전값 그대로", () => {
    expect(ratingScore(r(0, 0))).toBe(DEFAULT_PRIOR);
    expect(ratingScore(r(0, 0, 5))).toBe(1);
  });
  it("리뷰 1개 7점은 리뷰 8개 평균 6.5보다 낮게 평가된다 (보정 전에는 반대)", () => {
    const one = ratingScore(r(7, 1));
    const many = ratingScore(r(6.5, 8, 4.4));
    expect(one).toBeCloseTo((3 * 0.55 + 1) / 4);
    expect(many).toBeGreaterThan(one);
  });
  it("리뷰가 많아질수록 동료 평균에 가까워진다", () => {
    const a = ratingScore(r(7, 2)), b = ratingScore(r(7, 20));
    expect(b).toBeGreaterThan(a);
    expect(b).toBeLessThanOrEqual(1);
  });
  it("7점 환산", () => {
    expect(adjustedRating7(r(7, 100))).toBeGreaterThan(6.7);
  });
});
