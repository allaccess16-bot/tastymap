"use client";
import { useEffect } from "react";

/** 공유 링크로 들어오면 지도 상세 화면으로 바로 이동 (미리보기 크롤러는 이 페이지의 메타 태그만 읽음) */
export default function Go({ to, name }: { to: string; name?: string }) {
  useEffect(() => { location.replace(to); }, [to]);
  return (
    <main style={{ display: "grid", placeItems: "center", height: "100dvh", fontFamily: "inherit", color: "#8a8079" }}>
      <a href={to} style={{ color: "#007561", fontWeight: 700 }}>{name ? `${name} 보러 가기 →` : "청라 맛집 가이드맵 열기 →"}</a>
    </main>
  );
}
