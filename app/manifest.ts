import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "청라 맛집 가이드맵",
    short_name: "청라 맛집",
    description: "하나금융그룹 청라 HQ 반경 10km 맛집 지도",
    start_url: "/?from=pwa",
    display: "standalone",
    background_color: "#f7f4ef",
    theme_color: "#009178",
    lang: "ko",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
