import { ImageResponse } from "next/og";
import { koreanFont } from "@/lib/og";
import { Frame, OG_COLORS as C, OG_SIZE } from "@/lib/ogCard";

export const alt = "청라 맛집 가이드맵 — 하나금융그룹 청라 HQ 반경 10km";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image() {
  const lines = ["점심 뭐 먹지?", "청라 맛집 가이드맵", "HQ 반경 10km 맛집을 동료 리뷰·별점으로", "☀️ 점심 추천 뽑기", "🚗 점심 차량 시간", "📍 내비용 주소 복사"];
  const footer = "하나금융그룹 청라 HQ 임직원이 함께 만드는 맛집 지도";
  const font = await koreanFont(lines.join("") + footer);
  return new ImageResponse(
    (
      <Frame footer={footer}>
        <div style={{ display: "flex", fontSize: 40, color: C.accent }}>{lines[0]}</div>
        <div style={{ display: "flex", fontSize: 92, letterSpacing: -3, marginTop: 4 }}>{lines[1]}</div>
        <div style={{ display: "flex", fontSize: 34, color: C.muted, marginTop: 12 }}>{lines[2]}</div>
        <div style={{ display: "flex", gap: 14, marginTop: 36 }}>
          {lines.slice(3).map((t) => (
            <div key={t} style={{ display: "flex", fontSize: 28, background: "#fff", borderRadius: 999, padding: "10px 24px", boxShadow: "0 2px 6px rgba(0,0,0,.08)" }}>{t}</div>
          ))}
        </div>
      </Frame>
    ),
    { ...size, fonts: [{ name: "KR", data: font, weight: 800 }], emoji: "twemoji" },
  );
}
