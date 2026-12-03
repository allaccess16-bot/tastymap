"use client";
import { createClient } from "@supabase/supabase-js";

/** 방문 통계 기록 — 브라우저별 무작위 ID만 저장(개인정보·IP 없음). 관리자 세션·자동화 브라우저는 제외 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const sb = url && key ? createClient(url, key, { auth: { persistSession: false } }) : null;

function visitor(): string | null {
  try {
    let v = localStorage.getItem("cnmap.vid");
    if (!v) { v = crypto.randomUUID(); localStorage.setItem("cnmap.vid", v); }
    return v;
  } catch { return null; }
}
function source(): string | null {
  try {
    const from = new URLSearchParams(location.search).get("from");
    if (from) sessionStorage.setItem("cnmap.src", from);
    return sessionStorage.getItem("cnmap.src");
  } catch { return null; }
}
const skip = () => {
  if (typeof window === "undefined" || !sb) return true;
  if ((navigator as any).webdriver) return true;
  try { return !!sessionStorage.getItem("cnmap.admin"); } catch { return false; }
};

export function track(kind: "view" | "place" | "share" | "recommend" | "review" | "submit", restaurantId?: string) {
  if (skip()) return;
  const v = visitor(); if (!v) return;
  const uuid = restaurantId && /^[0-9a-f-]{36}$/i.test(restaurantId) ? restaurantId : null;
  sb!.rpc("track_event", { p_visitor: v, p_kind: kind, p_restaurant: uuid, p_src: source(), p_mobile: window.innerWidth <= 820 }).then(() => {}, () => {});
}
