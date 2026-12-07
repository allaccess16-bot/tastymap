import { describe, expect, it } from "vitest";
import { mapCategory } from "@/lib/kakaoCategory";

describe("카카오 분류 매핑", () => {
  it.each([
    ["음식점 > 한식 > 냉면", "한식", "냉면"],
    ["음식점 > 중식 > 중국요리", "중식", "중국요리"],
    ["음식점 > 아시아음식 > 베트남음식", "아시안", "베트남음식"],
    ["음식점 > 분식", "분식·간편식", "분식"],
    ["음식점 > 술집 > 호프,요리주점", "주점·바", "호프·요리주점"],
    ["음식점 > 카페 > 커피전문점", "카페·디저트", "커피전문점"],
    ["카페 > 커피전문점", "카페·디저트", "커피전문점"],
    ["", "한식", ""],
  ])("%s", (input, cat, sub) => {
    expect(mapCategory(input)).toEqual({ category: cat, sub });
  });
});
