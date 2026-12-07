import "server-only";

/**
 * 서버리스 인스턴스 메모리 기반 속도 제한·캐시 (최선 노력 방식)
 * - Vercel 은 요청을 여러 인스턴스로 나누므로 전체 합계를 정확히 세지는 못함. 반복 남용을 크게 줄이는 1차 방어선.
 * - 정확한 전역 제한이 필요하면 Vercel Firewall 의 Rate Limiting 규칙이나 Upstash Redis 로 옮깁니다 (docs 참고).
 */
type Bucket = { n: number; reset: number };
const buckets = new Map<string, Bucket>();

/** key 당 windowMs 동안 limit 회. 초과 시 다시 시도 가능한 초를 돌려줌 (null 이면 허용) */
export function rateLimit(key: string, limit: number, windowMs: number): number | null {
  const now = Date.now();
  if (buckets.size > 5000) for (const [k, b] of buckets) if (b.reset < now) buckets.delete(k);
  const b = buckets.get(key);
  if (!b || b.reset < now) { buckets.set(key, { n: 1, reset: now + windowMs }); return null; }
  if (b.n >= limit) return Math.ceil((b.reset - now) / 1000);
  b.n++;
  return null;
}

/** 요청자 IP (Vercel 이 x-forwarded-for 첫 값에 실제 IP를 넣음) */
export function clientIp(req: Request): string {
  return (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "unknown";
}

/** 다른 사이트의 페이지에서 보낸 요청이면 true (브라우저가 붙이는 Sec-Fetch-Site 기준. 헤더가 없으면 판단 보류) */
export function isCrossSite(req: Request): boolean {
  const s = req.headers.get("sec-fetch-site");
  return s === "cross-site";
}

/** 간단한 TTL 캐시 (가장 오래된 것부터 버림) */
export class TtlCache<V> {
  private m = new Map<string, { v: V; exp: number }>();
  constructor(private max: number) {}
  get(k: string): V | undefined {
    const e = this.m.get(k);
    if (!e) return undefined;
    if (e.exp < Date.now()) { this.m.delete(k); return undefined; }
    return e.v;
  }
  set(k: string, v: V, ttlMs: number) {
    if (this.m.size >= this.max) this.m.delete(this.m.keys().next().value as string);
    this.m.set(k, { v, exp: Date.now() + ttlMs });
  }
}

/** 시간 제한이 있는 fetch */
export async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const { timeoutMs = 5000, ...rest } = init;
  return fetch(url, { ...rest, signal: AbortSignal.timeout(timeoutMs) });
}
