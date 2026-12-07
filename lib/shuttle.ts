/** 회사 운영 점심 셔틀 (평일) */
import { holidayName } from "./holidays";
import { HQ } from "./config";
import { distanceKm } from "./geo";

export type StopId = "hq" | "nk" | "wc";
export type Stop = { id: StopId; name: string; short: string; note?: string; lat: number; lng: number };

export const STOPS: Record<StopId, Stop> = {
  hq: { id: "hq", name: "청라HQ", short: "HQ", lat: HQ.lat, lng: HQ.lng },
  nk: { id: "nk", name: "남광하우스토리", short: "남광", note: "복귀 버스는 길 건너편에서 타요", lat: 37.5349, lng: 126.6406 },
  wc: { id: "wc", name: "청라1복지센터", short: "복지센터", note: "청라1동 행정복지센터 앞", lat: 37.53266, lng: 126.65373 },
};

/** [버스번호, 각 정류장 시각] — 출발: HQ → 남광 → 복지센터 / 복귀: 복지센터 → 남광(건너편) → HQ */
export const OUTBOUND: { stops: StopId[]; buses: string[][] } = {
  stops: ["hq", "nk", "wc"],
  buses: [["11:30", "11:35", "11:40"], ["11:40", "11:45", "11:50"], ["11:50", "11:55", "12:00"], ["12:00", "12:05", "12:10"]],
};
export const INBOUND: { stops: StopId[]; buses: string[][] } = {
  stops: ["wc", "nk", "hq"],
  buses: [["12:20", "12:25", "12:30"], ["12:30", "12:35", "12:40"], ["12:40", "12:45", "12:50"], ["12:50", "12:55", "13:00"]],
};

/** 지도에 그릴 대략 경로 (도로 기준) */
export const ROUTE: [number, number][] = [
  [37.55475, 126.62704], [37.55494, 126.62676], [37.55452, 126.62475], [37.55371, 126.62481], [37.55586, 126.63339], [37.55582, 126.6344],
  [37.55536, 126.63555], [37.55163, 126.63273], [37.54989, 126.63194], [37.54174, 126.63181], [37.54174, 126.63653], [37.53418, 126.63657],
  [37.53419, 126.6406], [37.5349, 126.6406], [37.53598, 126.64061], [37.53609, 126.65329], [37.5327, 126.65328],
];

const toMin = (t: string) => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };

/** 한국 시간 기준 지금 (분, 평일 여부, 날짜, 공휴일 이름) */
export function seoulNow(d = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Seoul", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  const min = (Number(get("hour")) % 24) * 60 + Number(get("minute"));
  const ymd = `${get("year")}-${get("month")}-${get("day")}`;
  return { min, weekday: !["Sat", "Sun"].includes(get("weekday")), ymd, holiday: holidayName(ymd) };
}

export type NextBus = { dir: "out" | "in"; bus: number; time: string; stop: StopId; inMin: number } | null;
export type ShuttleStatus = "before" | "running" | "done" | "weekend" | "holiday";
/** 지정 정류장(없으면 각 방향 첫 정류장)에서 다음 버스 */
export function nextBus(now: { min: number; weekday: boolean; holiday?: string | null } = seoulNow()): { out: NextBus; in: NextBus; status: ShuttleStatus; holiday?: string } {
  if (!now.weekday) return { out: null, in: null, status: "weekend" };
  if (now.holiday) return { out: null, in: null, status: "holiday", holiday: now.holiday };
  const find = (tt: typeof OUTBOUND, dir: "out" | "in"): NextBus => {
    const i = tt.buses.findIndex((b) => toMin(b[0]) >= now.min);
    return i < 0 ? null : { dir, bus: i + 1, time: tt.buses[i][0], stop: tt.stops[0], inMin: toMin(tt.buses[i][0]) - now.min };
  };
  const out = find(OUTBOUND, "out"), inn = find(INBOUND, "in");
  const status = now.min < toMin(OUTBOUND.buses[0][0]) - 60 ? "before" : !inn ? "done" : "running";
  return { out, in: inn, status };
}

/** 가게에서 가장 가까운 셔틀 정류장 (HQ 제외). 걷기: 직선거리 × 1.3, 분당 70m */
export function nearestStop(lat: number, lng: number) {
  let best: { stop: Stop; m: number; walk: number } | null = null;
  for (const s of [STOPS.nk, STOPS.wc]) {
    const m = distanceKm(lat, lng, s.lat, s.lng) * 1000;
    if (!best || m < best.m) best = { stop: s, m, walk: Math.max(1, Math.round((m * 1.3) / 70)) };
  }
  return best!;
}
export const SHUTTLE_WALK_MAX = 10; // 도보 10분 이내면 '셔틀로 가기 좋은 곳'
export function shuttleWalk(lat: number, lng: number) {
  const n = nearestStop(lat, lng);
  return n.walk <= SHUTTLE_WALK_MAX ? n : null;
}

/** 이 정류장에 서는 시각들 */
export function timesAt(stop: StopId) {
  const col = (tt: typeof OUTBOUND) => { const i = tt.stops.indexOf(stop); return i < 0 ? [] : tt.buses.map((b) => b[i]); };
  return { out: col(OUTBOUND), in: col(INBOUND) };
}
