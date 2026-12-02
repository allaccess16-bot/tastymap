import type { Metadata, Viewport } from "next";
import "./globals.css";
import { siteUrl } from "@/lib/site";

const description = "하나금융그룹 청라 HQ 반경 10km 맛집 지도 — 동료 별점·리뷰, 점심 추천 뽑기, 점심 차량 시간, 내비용 주소까지";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl()),
  title: "청라 맛집 가이드맵",
  description,
  applicationName: "청라 맛집",
  appleWebApp: { capable: true, title: "청라 맛집", statusBarStyle: "default" },
  openGraph: { title: "청라 맛집 가이드맵", description, type: "website", locale: "ko_KR", siteName: "청라 맛집 가이드맵" },
  twitter: { card: "summary_large_image", title: "청라 맛집 가이드맵", description },
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#009178" };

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
