import { NextResponse } from "next/server";
import { HQ, RADIUS_KM } from "@/lib/config";
import { mapCategory } from "@/lib/kakaoCategory";
import { TtlCache, clientIp, fetchWithTimeout, isCrossSite, rateLimit } from "@/lib/rateLimit";

export const runtime = "nodejs";

async function kakao(path: string, key: string) {
  const r = await fetchWithTimeout(`https://dapi.kakao.com${path}`, { headers: { Authorization: `KakaoAK ${key}` }, cache: "no-store", timeoutMs: 5000 });
  if (!r.ok) throw new Error(`kakao ${r.status}`);
  return r.json();
}

/** Nominatim 이용 정책: 초당 1회 이하, 식별 가능한 User-Agent */
let lastNominatim = 0;
async function nominatim(q: string) {
  const wait = lastNominatim + 1100 - Date.now();
  if (wait > 0) await new Promise((r) => setTimeout(r, wait));
  lastNominatim = Date.now();
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&q=${encodeURIComponent(q)}`;
  const r = await fetchWithTimeout(u, { headers: { "User-Agent": "tastymap/1.0 (+https://tastymap.vercel.app)" }, cache: "no-store", timeoutMs: 6000 });
  if (!r.ok) throw new Error(`nominatim ${r.status}`);
  const j = (await r.json()) as any[];
  return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), type: j[0].addresstype as string } : null;
}

/** 성공한 결과만 캐시 (인스턴스 메모리 + Vercel CDN s-maxage) */
const cache = new TtlCache<unknown>(500);
const HOUR = 3600, DAY = 86400;
function json(body: unknown, status = 200, cacheSec = 0) {
  const headers: Record<string, string> = cacheSec && status === 200
    ? { "Cache-Control": `public, max-age=0, s-maxage=${cacheSec}, stale-while-revalidate=${cacheSec}` }
    : { "Cache-Control": "no-store" };
  return NextResponse.json(body, { status, headers });
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = process.env.KAKAO_REST_KEY;
  const q = (searchParams.get("q") ?? "").trim().slice(0, 60);
  const addr = (searchParams.get("addr") ?? "").trim().slice(0, 120);
  if (searchParams.has("status")) return json({ nameSearch: !!key }, 200, 300);
  if (!q && !addr) return json({ error: "q 또는 addr 필요" }, 400);
  if (q && !key) return json({ enabled: false, places: [] });

  // 남용 방지: 다른 사이트 페이지에서의 호출 차단 → 캐시 → IP당 분당 20회, 인스턴스 전체 분당 200회
  if (isCrossSite(req)) return json({ error: "허용되지 않은 요청입니다" }, 403);
  const cacheKey = q ? `q:${q}` : `a:${addr}`;
  const cached = cache.get(cacheKey);
  if (cached) return json(cached, 200, q ? HOUR : DAY);
  const retry = rateLimit(`ip:${clientIp(req)}`, 20, 60_000) ?? rateLimit("global", 200, 60_000);
  if (retry) {
    return NextResponse.json({ error: `요청이 많아요. ${retry}초 후 다시 시도해 주세요` }, { status: 429, headers: { "Retry-After": String(retry), "Cache-Control": "no-store" } });
  }

  // 가게 이름 검색 (카카오 로컬 키워드 검색, HQ 반경 10km)
  if (q) {
    try {
      const j = await kakao(`/v2/local/search/keyword.json?query=${encodeURIComponent(q)}&x=${HQ.lng}&y=${HQ.lat}&radius=${RADIUS_KM * 1000}&sort=accuracy&size=10`, key!);
      const places = (j.documents ?? []).map((d: any) => ({
        name: d.place_name, road: d.road_address_name || null, jibun: d.address_name || null, phone: d.phone || null,
        lat: Number(d.y), lng: Number(d.x), kakaoCategory: d.category_name, ...mapCategory(d.category_name ?? ""),
        placeUrl: (d.place_url || "").replace(/^http:/, "https:") || null,
      }));
      const body = { enabled: true, places };
      cache.set(cacheKey, body, HOUR * 1000);
      return json(body, 200, HOUR);
    } catch {
      return json({ enabled: true, places: [], error: "카카오 검색에 실패했어요. 잠시 후 다시 시도해 주세요" }, 502);
    }
  }

  // 주소 → 좌표 (키가 있으면 카카오 정확 좌표, 없거나 실패하면 OSM 근사)
  try {
    if (key) {
      try {
        const j = await kakao(`/v2/local/search/address.json?query=${encodeURIComponent(addr)}&size=1`, key);
        const d = j.documents?.[0];
        if (d) {
          const body = { lat: Number(d.y), lng: Number(d.x), precise: true };
          cache.set(cacheKey, body, DAY * 1000);
          return json(body, 200, DAY);
        }
      } catch { /* 카카오 실패 → OSM 으로 계속 */ }
    }
    const short = addr.replace(/^(.*?(?:로|길)\s*\d+(?:-\d+)?).*$/, "$1").replace(/^인천(광역시)?\s*(서구|서해구|검단구)\s*/, "");
    const found = (await nominatim(`${short}, 인천`)) ?? (await nominatim(`${short.replace(/\s*\d+(?:-\d+)?$/, "")}, 인천`));
    if (found) {
      const body = { lat: found.lat, lng: found.lng, precise: ["building", "amenity", "shop", "house"].includes(found.type) };
      cache.set(cacheKey, body, DAY * 1000);
      return json(body, 200, DAY);
    }
    return json({ error: "좌표를 찾지 못했어요" }, 404);
  } catch {
    return json({ error: "좌표 변환 실패" }, 502);
  }
}
