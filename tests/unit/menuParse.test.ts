import { describe, expect, it } from "vitest";
import { parseMenuLines } from "@/lib/menuParse";

describe("메뉴 텍스트 파싱", () => {
  it("한 줄 형식과 단위", () => {
    const m = parseMenuLines("김치찌개 9,000원\n★제육볶음 11000\n모둠회 시가\n냉면 9.5\n갈비 2만원");
    expect(m).toEqual([
      { name: "김치찌개", price: 9000, note: undefined, sig: false },
      { name: "제육볶음", price: 11000, note: undefined, sig: true },
      { name: "모둠회", price: null, note: "시가", sig: false },
      { name: "냉면", price: 9500, note: undefined, sig: false },
      { name: "갈비", price: 20000, note: undefined, sig: false },
    ]);
  });
  it("카카오 복사 형식 (분류 제목·설명·대표 표시)", () => {
    const m = parseMenuLines("탕류\n대표\n짬뽕\n해물 듬뿍\n10,000\n짜장면\n7,000\n메뉴 더보기");
    expect(m.map((x) => [x.name, x.price, x.sig])).toEqual([["짬뽕", 10000, true], ["짜장면", 7000, false]]);
  });
  it("같은 요청 안의 중복 메뉴명은 한 번만", () => {
    expect(parseMenuLines("김밥 4000\n김밥 4500").length).toBe(1);
  });
  it("보이지 않는 문자 제거, 최대 40개", () => {
    expect(parseMenuLines("라​면 5000")[0].name).toBe("라면");
    const many = Array.from({ length: 60 }, (_, i) => `메뉴${i} ${1000 + i}`).join("\n");
    expect(parseMenuLines(many).length).toBe(40);
  });
});
