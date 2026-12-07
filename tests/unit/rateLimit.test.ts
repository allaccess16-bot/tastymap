import { afterEach, describe, expect, it, vi } from "vitest";
import { TtlCache, clientIp, isCrossSite, rateLimit } from "@/lib/rateLimit";

afterEach(() => vi.useRealTimers());

describe("속도 제한", () => {
  it("한도까지 허용, 초과 시 재시도 초, 창이 지나면 다시 허용", () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const k = "t:" + Math.random();
    for (let i = 0; i < 3; i++) expect(rateLimit(k, 3, 60_000)).toBeNull();
    expect(rateLimit(k, 3, 60_000)).toBe(60);
    vi.setSystemTime(30_000);
    expect(rateLimit(k, 3, 60_000)).toBe(30);
    vi.setSystemTime(60_001);
    expect(rateLimit(k, 3, 60_000)).toBeNull();
  });
  it("키별로 따로 센다", () => {
    const a = "a:" + Math.random(), b = "b:" + Math.random();
    expect(rateLimit(a, 1, 60_000)).toBeNull();
    expect(rateLimit(a, 1, 60_000)).not.toBeNull();
    expect(rateLimit(b, 1, 60_000)).toBeNull();
  });
});

describe("요청 판별", () => {
  const req = (h: Record<string, string>) => new Request("https://x/api", { headers: h });
  it("IP: x-forwarded-for 첫 값", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(req({}))).toBe("unknown");
  });
  it("cross-site 만 차단, 헤더 없으면 허용", () => {
    expect(isCrossSite(req({ "sec-fetch-site": "cross-site" }))).toBe(true);
    expect(isCrossSite(req({ "sec-fetch-site": "same-origin" }))).toBe(false);
    expect(isCrossSite(req({}))).toBe(false);
  });
});

describe("TTL 캐시", () => {
  it("만료와 최대 개수", () => {
    vi.useFakeTimers(); vi.setSystemTime(0);
    const c = new TtlCache<number>(2);
    c.set("a", 1, 1000); c.set("b", 2, 1000); c.set("c", 3, 1000);
    expect(c.get("a")).toBeUndefined();
    expect(c.get("c")).toBe(3);
    vi.setSystemTime(1001);
    expect(c.get("c")).toBeUndefined();
  });
});
