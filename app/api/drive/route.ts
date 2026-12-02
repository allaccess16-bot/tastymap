import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { HQ } from "@/lib/config";
import { estimateLunchMin, osrmRoute } from "@/lib/drive";

export const runtime = "nodejs";
export const maxDuration = 60;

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
    const r = await fetch(url, { headers: { Authorization: `KakaoAK ${key}` } });
    if (!r.ok) throw new Error(`kakao ${r.status}`);
    const j = await r.json();
    const s = j.routes?.[0];
    if (!s || s.result_code !== 0) throw new Error(s?.result_msg ?? "경로 없음");
    return { sec: s.summary.duration as number, m: s.summary.distance as number };
  }));
  const avgMin = results.reduce((a, b) => a + b.sec, 0) / results.length / 60;
  return { min: Math.ceil(avgMin), km: Math.round(results[0].m / 100) / 10 };
}

async function pool<T>(items: T[], n: number, fn: (x: T) => Promise<void>) {
  const q = [...items];
  await Promise.all(Array.from({ length: n }, async () => { while (q.length) await fn(q.shift()!); }));
}

export async function POST(req: Request) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anon) return NextResponse.json({ error: "Supabase 미설정" }, { status: 500 });
  const { pass, onlyMissing } = await req.json().catch(() => ({}));
  if (!pass) return NextResponse.json({ error: "관리자 비밀번호 필요" }, { status: 401 });

  const sb = createClient(url, anon, { auth: { persistSession: false } });
  const login = await sb.rpc("admin_login", { p_pass: pass });
  if (login.error) return NextResponse.json({ error: login.error.message }, { status: 429 });
  if (!login.data) return NextResponse.json({ error: "관리자 비밀번호가 올바르지 않습니다" }, { status: 401 });

  let q = sb.from("restaurants").select("id, name, lat, lng, drive_min");
  if (onlyMissing) q = q.is("drive_min", null);
  const { data: list, error } = await q;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const key = process.env.KAKAO_REST_KEY;
  const source: "kakao" | "estimate" = key ? "kakao" : "estimate";
  const failed: string[] = [];
  let updated = 0;

  await pool(list ?? [], 4, async (r) => {
    try {
      let km: number, min: number;
      if (key) ({ km, min } = await kakaoLunch(key, r.lat, r.lng));
      else { const o = await osrmRoute(r.lat, r.lng); km = o.km; min = estimateLunchMin(o.freeMin); }
      const { data, error } = await sb.rpc("admin_update_restaurant", {
        p_pass: pass, p_id: r.id,
        p: { drive_min: min, drive_km: km, drive_source: source, drive_updated_at: new Date().toISOString() },
      });
      if (error || !data) throw new Error(error?.message ?? "update failed");
      updated++;
    } catch {
      failed.push(r.name);
    }
  });
  return NextResponse.json({ updated, source, failed });
}
