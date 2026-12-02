import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "청라 맛집 가이드맵",
  description: "하나금융그룹 청라 HQ 반경 10km 맛집 지도 — 별점과 댓글로 함께 만드는 점심·회식·접대 식당 가이드",
  openGraph: { title: "청라 맛집 가이드맵", description: "HQ 반경 10km 점심·회식·접대 맛집, 동료 평점 공유" },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#009178" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://cdn.jsdelivr.net" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Jua&display=swap" />
        <link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css" />
      </head>
      <body>{children}</body>
    </html>
  );
}
