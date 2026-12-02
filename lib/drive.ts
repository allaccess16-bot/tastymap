import { HQ } from "./config";

/** 점심 혼잡 보정 추정식: 도로 경로 자유주행 시간 × 1.35 + 2분(주차·신호) — 카카오 예측값이 없을 때 사용 */
export const estimateLunchMin = (freeFlowMin: number) => Math.ceil(freeFlowMin * 1.35 + 2);

/** OSRM 공개 라우터로 HQ→목적지 도로 경로 (거리 km, 자유주행 분) */
export async function osrmRoute(lat: number, lng: number) {
  const url = `https://router.project-osrm.org/route/v1/driving/${HQ.lng},${HQ.lat};${lng},${lat}?overview=false`;
  const r = await fetch(url);
  if (!r.ok) throw new Error(`OSRM ${r.status}`);
  const j = await r.json();
  const route = j.routes?.[0];
  if (!route) throw new Error("경로 없음");
  return { km: Math.round(route.distance / 100) / 10, freeMin: route.duration / 60 };
}
