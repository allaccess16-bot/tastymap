"use client";
import { createClient } from "@supabase/supabase-js";

/** 방문 통계 기록 — 브라우저별 무작위 ID만 저장(개인정보·IP 없음). 관리자 세션·자동화 브라우저는 제외 */
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const sb = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false, storageKey: "cnmap-track" } }) : null;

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

/** 같은 브라우저가 같은 가게 상세를 하루에 여러 번 열어도 1번만 기록 (HOT 부풀리기 방지 — 서버 hot_stats 도 방문자·날짜로 중복 제거) */
function seenToday(restaurantId: string): boolean {
  try {
    const day = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
    const key = "cnmap.seen";
    const raw = JSON.parse(localStorage.getItem(key) ?? "{}");
    const m: Record<string, string> = raw && typeof raw === "object" ? raw : {};
    if (m[restaurantId] === day) return true;
    for (const k of Object.keys(m)) if (m[k] !== day) delete m[k];
    m[restaurantId] = day;
    localStorage.setItem(key, JSON.stringify(m));
    return false;
  } catch { return false; }
}

export function track(kind: "view" | "place" | "share" | "recommend" | "review" | "submit", restaurantId?: string) {
  if (skip()) return;
  const v = visitor(); if (!v) return;
  const uuid = restaurantId && /^[0-9a-f-]{36}$/i.test(restaurantId) ? restaurantId : null;
  if (kind === "place" && uuid && seenToday(uuid)) return;
  sb!.rpc("track_event", { p_visitor: v, p_kind: kind, p_restaurant: uuid, p_src: source(), p_mobile: window.innerWidth <= 820 }).then(() => {}, () => {});
}
