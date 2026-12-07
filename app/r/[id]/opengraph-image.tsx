import { ImageResponse } from "next/og";
import { koreanFont } from "@/lib/og";
import { Frame, OG_COLORS as C, OG_SIZE } from "@/lib/ogCard";
import { getPlaceCard } from "@/lib/server";
import { catMeta, priceOf } from "@/lib/config";
import { splitAddress } from "@/lib/addr";
import { illustOf } from "@/lib/illust";
import { siteUrl } from "@/lib/site";

export const alt = "청라 맛집 가이드맵 추천 맛집";
export const size = OG_SIZE;
export const contentType = "image/png";
export const revalidate = 600;

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const r = await getPlaceCard(id);
  const name = r?.name ?? "청라 맛집 가이드맵";
  const meta = r ? catMeta(r.category) : { emoji: "🍽", color: C.brand };
  const sub = r ? [r.category, r.subcategory, priceOf(r.price_level)?.range].filter(Boolean).join(" · ") : "";
  const score = r?.review_count ? `${r.avg_rating.toFixed(1)}` : null;
  const addr = r?.address ? splitAddress(r.address).navi : "";
  const drive = r?.drive_min != null ? `🚗 점심 차로 ${r.drive_min}분` : "";
  const kakao = r?.kakao_rating != null ? `카카오맵 ${Number(r.kakao_rating).toFixed(1)}/5` : "";
  const footer = "동료 추천 · 하나금융그룹 청라 HQ 맛집 가이드맵";
  const text = [name, sub, score ?? "", "동료 평점/7리뷰개아직 리뷰가 없어요", addr, drive, kakao, footer, "0123456789"].join("");
  const font = await koreanFont(text);
  return new ImageResponse(
    (
      <Frame footer={footer}>
        <div style={{ display: "flex", alignItems: "center", gap: 36 }}>
          {r?.photo_url
            ? <img src={r.photo_url} width={200} height={200} style={{ width: 200, height: 200, borderRadius: 44, objectFit: "cover" }} />
            : <div style={{ display: "flex", width: 200, height: 200, borderRadius: 44, background: `${meta.color}2a`, alignItems: "center", justifyContent: "center" }}><img src={`${siteUrl()}${illustOf({ name, category: r?.category ?? "", subcategory: r?.subcategory })}`} width={150} height={150} /></div>}
          <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
            <div style={{ display: "flex", fontSize: name.length > 12 ? 64 : 80, letterSpacing: -2, lineHeight: 1.1 }}>{name}</div>
            {sub && <div style={{ display: "flex", fontSize: 32, color: C.muted, marginTop: 10 }}>{sub}</div>}
          </div>
        </div>
        <div style={{ display: "flex", gap: 16, marginTop: 40, alignItems: "center" }}>
          <div style={{ display: "flex", alignItems: "baseline", background: "#fff", borderRadius: 24, padding: "14px 26px", boxShadow: "0 2px 6px rgba(0,0,0,.08)" }}>
            {score ? (<><span style={{ fontSize: 30, color: C.muted, marginRight: 12 }}>동료 평점</span><span style={{ fontSize: 56, color: C.accent }}>{score}</span><span style={{ fontSize: 30, color: C.muted }}>/7 · 리뷰 {r!.review_count}개</span></>)
              : <span style={{ fontSize: 30, color: C.muted }}>아직 리뷰가 없어요</span>}
          </div>
          {drive && <div style={{ display: "flex", fontSize: 30, background: "#e3f3ee", color: C.brand, borderRadius: 24, padding: "18px 24px" }}>{drive}</div>}
          {kakao && <div style={{ display: "flex", fontSize: 30, background: "#fee500", color: "#3a1d1d", borderRadius: 24, padding: "18px 24px" }}>{kakao}</div>}
        </div>
        {addr && <div style={{ display: "flex", fontSize: 30, color: C.ink, marginTop: 26 }}>📍 {addr}</div>}
      </Frame>
    ),
    { ...size, fonts: [{ name: "KR", data: font, weight: 800 }], emoji: "twemoji" },
  );
}
