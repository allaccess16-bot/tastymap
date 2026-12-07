import { describe, expect, it } from "vitest";
import { computeHot } from "@/lib/hot";
import type { Restaurant } from "@/lib/types";

const base = (id: string, o: Partial<Restaurant> = {}) => ({ id, name: id, avg_rating: 0, review_count: 0, kakao_rating: null, kakao_review_count: null, tags: [], ...o }) as unknown as Restaurant;

describe("HOT 선정", () => {
  it("리뷰 1개 7점만으로는 평점 가산(4점)을 받지 않는다", () => {
    const hot = computeHot([base("a", { avg_rating: 7, review_count: 1 })], []);
    expect(hot.size).toBe(0);
  });
  it("리뷰 2개 평균 7 + 카카오 4.5는 보정 후에도 평점 가산", () => {
    const hot = computeHot([base("a", { avg_rating: 7, review_count: 2, kakao_rating: 4.5 as any, tags: ["카카오 랭킹"] })], []);
    expect(hot.get("a")?.score).toBe(10);
  });
  it("조회·리뷰 점수 합산과 순위, 5점 미만 제외, 최대 8곳", () => {
    const items = Array.from({ length: 12 }, (_, i) => base(`r${i}`));
    const stats = items.map((r, i) => ({ restaurant_id: r.id, views7: i, reviews14: 0 }));
    const hot = computeHot(items, stats);
    expect(hot.size).toBe(7); // 조회 5~11회 → 7곳 (8곳 한도 이내)
    expect(hot.get("r11")?.rank).toBe(1);
    expect(hot.has("r4")).toBe(false);
  });
});
