import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { HQ } from "@/lib/config";
import { estimateLunchMin, osrmRoute, withRetry } from "@/lib/drive";
import { fetchWithTimeout } from "@/lib/rateLimit";

export const runtime = "nodejs";
export const maxDuration = 60;

/** 한 번 호출에 처리할 가게 수 — 나머지는 응답의 next 로 이어서 호출 (서버리스 실행시간 초과 방지) */
const BATCH = 12;
/** 이 시간이 지나면 새 가게는 시작하지 않고 응답 (maxDuration 60초보다 넉넉히 짧게) */
const DEADLINE_MS = 40_000;

/** 다음 평일 날짜(KST)의 지정 시각을 카카오 departure_time 형식(YYYYMMDDHHmm)으로 */
function nextWeekdayAt(hh: number, mm: number) {
  const now = new Date(Date.now() + 9 * 3600_000); // KST
  const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(hh)}${p(mm)}`;
}

/** 카카오모빌리티 미래 운행정보: 11:30 / 12:15 / 13:00 출발 예측 소요시간 평균 */
async function kakaoLunch(key: string, lat: number, lng: number) {
  const slots = [[11, 30], [12, 15], [13, 0]].map(([h, m]) => nextWeekdayAt(h, m));
  const results = await Promise.all(slots.map(async (t) => {
    const url = `https://apis-navi.kakaomobility.com/v1/future/directions?origin=${HQ.lng},${HQ.lat}&destination=${lng},${lat}&departure_time=${t}&priority=RECOMMEND`;
    const r = await fetchWithTimeout(url, { headers: { Authorization: `KakaoAK ${key}` }, timeoutMs: 6000 });
    if (!r.ok) throw new Error(`kakao ${r.status}`);
    const j = await r.json();
    const s = j.routes?.[0];
    if (!s || s.result_code !== 0) throw new Error(s?.result_msg ?? "경로 없음");
    return { sec: s.summary.duration as number, m: s.summary.distance as number };
  }));
  const avgMin = results.reduce((a, b) => a + b.sec, 0) / results.length / 60;
  return { min: Math.ceil(avgMin), km: Math.round(results[0].m / 100) / 10 };
}

type Mode = "missing" | "all" | "ids";
type Row = { id: string; name: string; lat: number; lng: number; drive_min: number | null };

export async function POST(req: Request) {
  const started = Date.now();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.json({ error: "Supabase 미설정" }, { status: 500 });
  const body = await req.json().catch(() => ({}));
  const pass: string | undefined = body.pass;
  // 이전 버전 호환: onlyMissing(boolean)
  const mode: Mode = body.mode ?? (body.onlyMissing === false ? "all" : "missing");
  const ids: string[] = Array.isArray(body.ids) ? body.ids.filter((x: unknown) => typeof x === "string").slice(0, 200) : [];
  const offset = Math.max(0, Number(body.offset) || 0);
  /** missing 모드에서 이미 실패한 가게 (다시 시도하지 않고 건너뜀) */
  const skip = new Set<string>(Array.isArray(body.skip) ? body.skip.filter((x: unknown) => typeof x === "string").slice(0, 500) : []);
  if (!pass) return NextResponse.json({ error: "관리자 인증 필요" }, { status: 401 });

  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const login = await sb.rpc("admin_login", { p_pass: pass });
  if (login.error) return NextResponse.json({ error: login.error.message }, { status: 429 });
  if (!login.data) return NextResponse.json({ error: "관리자 인증에 실패했습니다" }, { status: 401 });

  let q = sb.from("restaurants").select("id, name, lat, lng, drive_min").order("name");
  if (mode === "missing") q = q.is("drive_min", null);
  if (mode === "ids") q = q.in("id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
  const { data: list, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // 'missing' 은 처리할수록 목록이 줄어드므로 (실패분을 뺀) 앞에서부터, 나머지는 offset 부터
  const all = ((list ?? []) as Row[]).filter((r) => mode !== "missing" || !skip.has(r.id));
  const start = mode === "missing" ? 0 : offset;
  const batch = all.slice(start, start + BATCH);

  const key = process.env.KAKAO_REST_KEY;
  const failed: { id: string; name: string; reason: string }[] = [];
  const bySource = { kakao: 0, estimate: 0 };
  let processed = 0;

  for (const r of batch) {
    if (Date.now() - started > DEADLINE_MS) break;
    processed++;
    try {
      let km: number, min: number, source: "kakao" | "estimate";
      try {
        if (!key) throw new Error("no key");
        ({ km, min } = await withRetry(() => kakaoLunch(key, r.lat, r.lng), 2));
        source = "kakao";
      } catch {
        // 카카오 실패(또는 키 없음) → 도로 경로 기반 추정으로 대체하고 출처를 'estimate' 로 표시
        const o = await withRetry(() => osrmRoute(r.lat, r.lng, 6000), 2);
        km = o.km; min = estimateLunchMin(o.freeMin); source = "estimate";
      }
      const { data, error } = await sb.rpc("admin_update_restaurant", {
        p_pass: pass, p_id: r.id,
        p: { drive_min: min, drive_km: km, drive_source: source, drive_updated_at: new Date().toISOString() },
      });
      if (error || !data) throw new Error(error?.message ?? "저장 실패");
      bySource[source]++;
    } catch (e: any) {
      failed.push({ id: r.id, name: r.name, reason: String(e?.message ?? e).slice(0, 80) });
    }
  }

  const consumed = start + processed;
  const more = processed > 0 && consumed < all.length;
  return NextResponse.json({
    updated: bySource.kakao + bySource.estimate, bySource, failed, total: all.length + skip.size,
    // 다음 호출: missing 은 offset 0 + skip 에 실패분 추가, 나머지는 offset = next
    next: more ? (mode === "missing" ? 0 : consumed) : null,
  });
}
