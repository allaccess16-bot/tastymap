import { describe, expect, it } from "vitest";
import { nextBus, seoulNow, timesAt } from "@/lib/shuttle";
import { HOLIDAY_DATA_UNTIL, PUBLIC_HOLIDAYS, holidayName } from "@/lib/holidays";

describe("셔틀 시간표", () => {
  it("평일 11:00 → 11:30 첫차까지 30분", () => {
    const nb = nextBus({ min: 11 * 60, weekday: true });
    expect(nb.status).toBe("running");
    expect(nb.out).toMatchObject({ bus: 1, time: "11:30", inMin: 30 });
  });
  it("평일 13:10 → 운행 종료", () => {
    expect(nextBus({ min: 13 * 60 + 10, weekday: true }).status).toBe("done");
  });
  it("주말 → weekend", () => {
    expect(nextBus({ min: 11 * 60, weekday: false }).status).toBe("weekend");
  });
  it("평일 공휴일 → holiday, 버스 없음", () => {
    const nb = nextBus({ min: 11 * 60, weekday: true, holiday: "성탄절" });
    expect(nb).toMatchObject({ status: "holiday", holiday: "성탄절", out: null, in: null });
  });
  it("seoulNow: UTC 자정 직전도 한국 날짜·공휴일로 판단 (2026-12-24 15:30Z = 12/25 00:30 KST)", () => {
    const n = seoulNow(new Date("2026-12-24T15:30:00Z"));
    expect(n.ymd).toBe("2026-12-25");
    expect(n.min).toBe(30);
    expect(n.weekday).toBe(true);
    expect(n.holiday).toBe("성탄절");
  });
  it("seoulNow: 평일 일반일은 공휴일 아님", () => {
    expect(seoulNow(new Date("2026-12-07T02:00:00Z")).holiday).toBeNull();
  });
  it("정류장별 시각", () => {
    expect(timesAt("nk").out[0]).toBe("11:35");
    expect(timesAt("hq").in.at(-1)).toBe("13:00");
  });
});

describe("공휴일 표", () => {
  it("날짜 형식과 범위", () => {
    for (const k of Object.keys(PUBLIC_HOLIDAYS)) {
      expect(k).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number(k.slice(0, 4))).toBeLessThanOrEqual(HOLIDAY_DATA_UNTIL);
    }
  });
  it("대체공휴일은 모두 평일", () => {
    for (const [k, v] of Object.entries(PUBLIC_HOLIDAYS)) if (v.startsWith("대체")) expect([0, 6]).not.toContain(new Date(k + "T00:00:00Z").getUTCDay());
  });
  it("holidayName", () => {
    expect(holidayName("2026-10-09")).toBe("한글날");
    expect(holidayName("2026-10-08")).toBeNull();
  });
});
