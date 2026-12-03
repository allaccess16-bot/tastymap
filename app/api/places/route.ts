import { NextResponse } from "next/server";
import { HQ, RADIUS_KM } from "@/lib/config";

export const runtime = "nodejs";

/** 카카오 분류 → 앱 음식 종류 */
function mapCategory(kakao: string): { category: string; sub: string } {
  const parts = kakao.split(">").map((s) => s.trim()).filter(Boolean);
  const [, main = "", ...rest] = parts; // "음식점 > 한식 > 냉면"
  const sub = rest.join(" ").replace(/,/g, "·") || main;
  const table: [RegExp, string][] = [
    [/^한식/, "한식"], [/^중식/, "중식"], [/^일식/, "일식"], [/^양식/, "양식"],
    [/아시아|베트남|태국|인도/, "아시안"], [/퓨전/, "퓨전"],
    [/분식|패스트푸드|간식|도시락|뷔페/, "분식·간편식"], [/카페|디저트|베이커리|제과/, "카페·디저트"], [/술집|호프|와인|이자카야|포장마차|바$/, "주점·바"],
  ];
  const hit = table.find(([re]) => re.test(main) || re.test(parts[0] ?? ""));
  return { category: hit?.[1] ?? (parts[0] === "카페" ? "카페·디저트" : "한식"), sub };
}

async function kakao(path: string, key: string) {
  const r = await fetch(`https://dapi.kakao.com${path}`, { headers: { Authorization: `KakaoAK ${key}` }, cache: "no-store" });
  if (!r.ok) throw new Error(`kakao ${r.status}`);
  return r.json();
}

async function nominatim(q: string) {
  const u = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=kr&q=${encodeURIComponent(q)}`;
  const r = await fetch(u, { headers: { "User-Agent": "cheongna-food-map/1.0" }, cache: "no-store" });
  const j = (await r.json()) as any[];
  return j[0] ? { lat: Number(j[0].lat), lng: Number(j[0].lon), type: j[0].addresstype as string } : null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const key = process.env.KAKAO_REST_KEY;
  const q = (searchParams.get("q") ?? "").trim().slice(0, 60);
  const addr = (searchParams.get("addr") ?? "").trim().slice(0, 120);

  if (searchParams.has("status")) return NextResponse.json({ nameSearch: !!key });

  // 가게 이름 검색 (카카오 로컬 키워드 검색, HQ 반경 10km)
  if (q) {
    if (!key) return NextResponse.json({ enabled: false, places: [] });
    try {
      const j = await kakao(`/v2/local/search/keyword.json?query=${encodeURIComponent(q)}&x=${HQ.lng}&y=${HQ.lat}&radius=${RADIUS_KM * 1000}&sort=accuracy&size=10`, key);
      const places = (j.documents ?? []).map((d: any) => ({
        name: d.place_name, road: d.road_address_name || null, jibun: d.address_name || null, phone: d.phone || null,
        lat: Number(d.y), lng: Number(d.x), kakaoCategory: d.category_name, ...mapCategory(d.category_name ?? ""),
        placeUrl: (d.place_url || "").replace(/^http:/, "https:") || null,
      }));
      return NextResponse.json({ enabled: true, places });
    } catch (e: any) {
      return NextResponse.json({ enabled: true, places: [], error: "카카오 검색에 실패했어요" }, { status: 502 });
    }
  }

  // 주소 → 좌표 (키가 있으면 카카오 정확 좌표, 없으면 OSM 근사)
  if (addr) {
    try {
      if (key) {
        const j = await kakao(`/v2/local/search/address.json?query=${encodeURIComponent(addr)}&size=1`, key);
        const d = j.documents?.[0];
        if (d) return NextResponse.json({ lat: Number(d.y), lng: Number(d.x), precise: true });
      }
      const short = addr.replace(/^(.*?(?:로|길)\s*\d+(?:-\d+)?).*$/, "$1").replace(/^인천(광역시)?\s*(서구|서해구|검단구)\s*/, "");
      const hit = (await nominatim(`${short}, 인천`)) ?? (await nominatim(`${short.replace(/\s*\d+(?:-\d+)?$/, "")}, 인천`));
      if (hit) return NextResponse.json({ lat: hit.lat, lng: hit.lng, precise: ["building", "amenity", "shop", "house"].includes(hit.type) });
      return NextResponse.json({ error: "좌표를 찾지 못했어요" }, { status: 404 });
    } catch {
      return NextResponse.json({ error: "좌표 변환 실패" }, { status: 502 });
    }
  }
  return NextResponse.json({ error: "q 또는 addr 필요" }, { status: 400 });
}
