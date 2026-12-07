import { HQ } from "./config";

/** 점심 혼잡 보정 추정식: 도로 경로 자유주행 시간 × 1.35 + 2분(주차·신호) — 카카오 예측값이 없을 때 사용 */
export const estimateLunchMin = (freeFlowMin: number) => Math.ceil(freeFlowMin * 1.35 + 2);

/** OSRM 공개 라우터로 HQ→목적지 도로 경로 (거리 km, 자유주행 분) */
export async function osrmRoute(lat: number, lng: number, timeoutMs = 8000) {
  const url = `https://router.project-osrm.org/route/v1/driving/${HQ.lng},${HQ.lat};${lng},${lat}?overview=false`;
  const r = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!r.ok) throw new Error(`OSRM ${r.status}`);
  const j = await r.json();
  const route = j.routes?.[0];
  if (!route) throw new Error("경로 없음");
  return { km: Math.round(route.distance / 100) / 10, freeMin: route.duration / 60 };
}

/** 실패하면 잠깐 쉬었다가 다시 시도 (지수 백오프) */
export async function withRetry<T>(fn: () => Promise<T>, tries = 2, baseMs = 400): Promise<T> {
  let last: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); } catch (e) { last = e; if (i < tries - 1) await new Promise((r) => setTimeout(r, baseMs * 2 ** i)); }
  }
  throw last;
}
