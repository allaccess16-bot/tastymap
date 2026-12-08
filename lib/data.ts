"use client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import seed from "@/data/seed.json";
import type { NewRestaurant, NewReview, Restaurant, Review } from "./types";
import { preparePhoto } from "./photo";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
// Supabase 로그인(Auth)은 쓰지 않으므로 세션 저장 끔
const sb: SupabaseClient | null = url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;

/** Supabase 미설정 시 브라우저 localStorage 로 동작하는 데모 모드 */
export const isDemo = !sb;

const REVIEW_COLS = "id, restaurant_id, nickname, rating, comment, visit_purpose, photo_url, photo_thumb_url, created_at";
const LS_REVIEWS = "cnmap.demo.reviews";
const LS_PLACES = "cnmap.demo.places";

function lsGet<T>(k: string, fallback: T): T {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}
function lsSet(k: string, v: unknown) {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {}
}

type DemoReview = Review & { password: string };

function demoRestaurants(): Restaurant[] {
  const reviews = lsGet<DemoReview[]>(LS_REVIEWS, []);
  const base = (seed.restaurants as any[]).map(({ key, ...r }) => ({
    subcategory: null, address: null, address_detail: null, jibun_address: null, address_note: null,
    hours: null, phone: null, parking: null, signature: null, price_level: null, description: null,
    meal_times: ["lunch", "dinner"], tags: [], has_private_room: false, good_for_vip: false, good_for_group: false,
    location_verified: false, source: null,
    drive_min: null, drive_km: null, drive_source: null, drive_updated_at: null,
    kakao_rating: null, kakao_review_count: null, kakao_place_url: null, kakao_checked_at: null,
    photo_url: null, photo_thumb_url: null, photo_by: null,
    ...r,
    id: key, created_by: "seed", created_at: "2026-12-01T00:00:00Z",
  }));
  const all = [...base, ...lsGet<any[]>(LS_PLACES, [])];
  return all.map((r) => {
    const rs = reviews.filter((v) => v.restaurant_id === r.id);
    const avg = rs.length ? rs.reduce((s, v) => s + v.rating, 0) / rs.length : 0;
    return {
      ...r,
      avg_rating: Math.round(avg * 100) / 100,
      review_count: rs.length,
      vip_votes: rs.filter((v) => v.visit_purpose === "접대/VIP" || v.visit_purpose === "감사대응").length,
    };
  });
}

export async function listRestaurants(): Promise<Restaurant[]> {
  if (!sb) return demoRestaurants();
  const { data, error } = await sb.from("restaurant_stats").select("*").order("name");
  if (error) throw new Error(error.message);
  // 카카오 평점 0 은 '평점 없음'으로 취급 (0.0점으로 보이지 않게)
  return (data as Restaurant[]).map((r) => (r.kakao_rating != null && Number(r.kakao_rating) <= 0 ? { ...r, kakao_rating: null } : r));
}

export async function listReviews(restaurantId: string): Promise<Review[]> {
  if (!sb) {
    return lsGet<DemoReview[]>(LS_REVIEWS, [])
      .filter((v) => v.restaurant_id === restaurantId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(({ password, ...v }) => v);
  }
  const { data, error } = await sb.from("reviews").select(REVIEW_COLS)
    .eq("restaurant_id", restaurantId).order("created_at", { ascending: false }).limit(200);
  if (error) throw new Error(error.message);
  return data as Review[];
}

export async function addReview(r: NewReview): Promise<void> {
  if (!sb) {
    const all = lsGet<DemoReview[]>(LS_REVIEWS, []);
    all.push({ ...r, id: crypto.randomUUID(), created_at: new Date().toISOString() });
    lsSet(LS_REVIEWS, all);
    return;
  }
  const { error } = await sb.rpc("add_review2", {
    p_restaurant_id: r.restaurant_id, p_nickname: r.nickname, p_rating: r.rating,
    p_comment: r.comment, p_visit_purpose: r.visit_purpose ?? "", p_password: r.password,
    p_photo_url: r.photo_url ?? "", p_photo_thumb: r.photo_thumb_url ?? "",
  });
  if (error) throw new Error(error.message);
}

export async function deleteReview(id: string, password: string): Promise<boolean> {
  if (!sb) {
    const all = lsGet<DemoReview[]>(LS_REVIEWS, []);
    const next = all.filter((v) => !(v.id === id && v.password === password));
    lsSet(LS_REVIEWS, next);
    return next.length < all.length;
  }
  const { data, error } = await sb.rpc("delete_review", { p_id: id, p_password: password });
  if (error) throw new Error(error.message);
  return !!data;
}

/** 맛집 등록: 일반 사용자는 '승인 대기', 관리자 로그인 상태면 바로 공개 */
export async function addRestaurant(r: NewRestaurant): Promise<{ id: string; status: "pending" | "approved" }> {
  if (!sb) {
    const id = crypto.randomUUID();
    const places = lsGet<any[]>(LS_PLACES, []);
    places.push({ ...r, id, source: null, created_at: new Date().toISOString() });
    lsSet(LS_PLACES, places);
    return { id, status: "approved" };
  }
  const { data, error } = await sb.rpc("submit_restaurant", { p: r, p_pass: getAdminPass() ?? null });
  if (error) throw new Error(error.message.includes("within_10km") ? "HQ 반경 10km 밖의 위치입니다" : error.message);
  return data as { id: string; status: "pending" | "approved" };
}

/* ================= 관리자 ================= */
const ADMIN_KEY = "cnmap.admin";

export function getAdminPass(): string | null {
  try { return sessionStorage.getItem(ADMIN_KEY); } catch { return null; }
}
export function clearAdmin() {
  try { sessionStorage.removeItem(ADMIN_KEY); } catch {}
}

async function adminRpc(fn: string, args: Record<string, unknown>): Promise<boolean> {
  if (!sb) throw new Error("데모 모드에서는 관리자 기능을 쓸 수 없습니다");
  const pass = getAdminPass();
  if (!pass) throw new Error("관리자 로그인이 필요합니다");
  const { data, error } = await sb.rpc(fn, { p_pass: pass, ...args });
  if (error) throw new Error(error.message);
  if (data === false) throw new Error(pass.startsWith("tok_") ? "로그인이 만료됐거나 대상이 없습니다. 다시 로그인해 주세요" : "권한이 없거나 대상이 없습니다 (비밀번호 변경 여부 확인)");
  return true;
}

/**
 * 관리자 로그인: 마이그레이션 011 이후에는 비밀번호 대신 12시간짜리 세션 토큰(tok_…)을 이 탭에 보관.
 * 기존 RPC 들의 p_pass 자리에 토큰을 넣으면 DB(_admin_ok)가 인정함.
 * 011 적용 전 DB(admin_login2 없음)에서는 예전 방식으로 동작 → 코드와 DB 배포 순서가 바뀌어도 깨지지 않음.
 */
export async function adminLogin(pass: string): Promise<boolean> {
  if (!sb) throw new Error("데모 모드에서는 관리자 기능을 쓸 수 없습니다");
  const t = await sb.rpc("admin_login2", { p_pass: pass });
  if (!t.error) {
    if (t.data) { try { sessionStorage.setItem(ADMIN_KEY, t.data as string); } catch {} }
    return !!t.data;
  }
  if (!isMissingFn(t.error)) throw new Error(t.error.message);
  const { data, error } = await sb.rpc("admin_login", { p_pass: pass });
  if (error) throw new Error(error.message);
  if (data) { try { sessionStorage.setItem(ADMIN_KEY, pass); } catch {} }
  return !!data;
}
const isMissingFn = (e: { code?: string; message: string }) => e.code === "PGRST202" || /could not find the function/i.test(e.message);

export async function adminLogout() {
  const tok = getAdminPass();
  clearAdmin();
  if (sb && tok?.startsWith("tok_")) await sb.rpc("admin_logout", { p_token: tok }).then(() => {}, () => {});
}

/** 비밀번호 변경은 현재 비밀번호를 다시 입력받아 처리. 변경되면 모든 세션이 끝나므로 새 비밀번호로 다시 로그인 */
export async function adminChangePassword(current: string, next: string) {
  if (!sb) throw new Error("데모 모드에서는 관리자 기능을 쓸 수 없습니다");
  const { data, error } = await sb.rpc("admin_change_password", { p_pass: current, p_new: next });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("현재 비밀번호가 올바르지 않습니다");
  clearAdmin();
  await adminLogin(next);
}
export const adminClearReviewPhoto = (id: string) => adminRpc("admin_clear_review_photo", { p_id: id });
export const adminDeleteReview = (id: string) => adminRpc("admin_delete_review", { p_id: id });
export const adminUpdateReview = (id: string, v: { rating: number; comment: string; nickname: string; visit_purpose: string | null }) =>
  adminRpc("admin_update_review", { p_id: id, p_rating: v.rating, p_comment: v.comment, p_nickname: v.nickname, p_visit_purpose: v.visit_purpose ?? "" });
export const adminUpdateRestaurant = (id: string, patch: Record<string, unknown>) => adminRpc("admin_update_restaurant", { p_id: id, p: patch });
export async function adminListPending(): Promise<Restaurant[]> {
  if (!sb) return [];
  const pass = getAdminPass();
  if (!pass) throw new Error("관리자 로그인이 필요합니다");
  const { data, error } = await sb.rpc("admin_list_pending", { p_pass: pass });
  if (error) throw new Error(error.message);
  return (data ?? []) as Restaurant[];
}
export const adminDecideRestaurant = (id: string, approve: boolean) => adminRpc("admin_decide_restaurant", { p_id: id, p_approve: approve });
export const adminDeleteRestaurant = (id: string) => adminRpc("admin_delete_restaurant", { p_id: id });

export type DriveResult = { updated: number; kakao: number; estimate: number; failed: { id: string; name: string; reason: string }[] };
/**
 * 점심 차량 이동시간 재계산 — 서버가 12곳씩 나눠 처리하므로 끝날 때까지 이어서 호출
 * mode: missing(빈 항목) | all(전체) | ids(지정한 가게, 예: 지난번 실패한 곳)
 */
export async function adminRecomputeDrive(mode: "missing" | "all" | "ids", opts: { ids?: string[]; onProgress?: (done: number, total: number) => void } = {}): Promise<DriveResult> {
  const pass = getAdminPass();
  if (!pass) throw new Error("관리자 로그인이 필요합니다");
  const out: DriveResult = { updated: 0, kakao: 0, estimate: 0, failed: [] };
  let offset = 0;
  for (let guard = 0; guard < 60; guard++) {
    const res = await fetch("/api/drive", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ pass, mode, ids: opts.ids, offset, skip: out.failed.map((f) => f.id) }) });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(j.error ?? `실패 (${res.status})`);
    out.updated += j.updated; out.kakao += j.bySource?.kakao ?? 0; out.estimate += j.bySource?.estimate ?? 0;
    out.failed.push(...(j.failed ?? []));
    opts.onProgress?.(out.updated + out.failed.length, j.total ?? 0);
    if (j.next == null) break;
    offset = j.next;
  }
  return out;
}

/* ================= 사진 ================= */

/** 사진을 줄여서 photos/uploads/ 에 올리고 공개 URL 반환 */
export async function uploadPhoto(file: File): Promise<{ url: string; thumb: string }> {
  if (!sb) throw new Error("데모 모드에서는 사진을 올릴 수 없습니다");
  const { full, thumb } = await preparePhoto(file);
  const id = crypto.randomUUID();
  const put = async (path: string, blob: Blob) => {
    const { error } = await sb!.storage.from("photos").upload(path, blob, { contentType: "image/jpeg", upsert: false, cacheControl: "31536000" });
    if (error) {
      // 업로드 정책 거부 = 전체 업로드 한도(1시간 60파일·하루 200파일) 초과
      if (/row-level security|violates|Unauthorized|403/i.test(error.message)) throw new Error("지금은 사진 업로드가 많아요. 잠시 후 다시 시도해 주세요");
      throw new Error(`업로드 실패: ${error.message}`);
    }
    return sb!.storage.from("photos").getPublicUrl(path).data.publicUrl;
  };
  const [url, t] = await Promise.all([put(`uploads/${id}.jpg`, full), put(`uploads/${id}_t.jpg`, thumb)]);
  return { url, thumb: t };
}

/** 대표사진이 비어 있을 때만 등록 (이미 있으면 false) */
export async function setPhotoIfEmpty(id: string, url: string, thumb: string, by: string) {
  if (!sb) throw new Error("데모 모드");
  const { data, error } = await sb.rpc("set_photo_if_empty", { p_id: id, p_url: url, p_thumb: thumb, p_by: by });
  if (error) throw new Error(error.message);
  return !!data;
}

export type AdminStats = {
  live: number; today_visitors: number; today_views: number; total_visitors: number; total_visits?: number; total_views: number;
  total_place_views: number; shares: number; recommends: number; mobile_ratio: number | null; since: string | null;
  daily: { d: string; visitors: number; views: number }[];
  top_places: { name: string; n: number }[];
  sources: { src: string; n: number }[];
};
export async function adminStats(): Promise<AdminStats> {
  if (!sb) throw new Error("데모 모드에서는 통계를 볼 수 없습니다");
  const pass = getAdminPass();
  if (!pass) throw new Error("관리자 로그인이 필요합니다");
  const { data, error } = await sb.rpc("admin_stats", { p_pass: pass });
  if (error) throw new Error(error.message);
  if (!data) throw new Error("권한이 없습니다 (비밀번호 변경 여부 확인)");
  return data as AdminStats;
}

export async function listHot(): Promise<import("./hot").HotStat[]> {
  if (!sb) return [];
  const { data, error } = await sb.rpc("hot_stats");
  if (error) return [];
  return (data ?? []) as import("./hot").HotStat[];
}

/* ===== 메뉴판 ===== */
export type MenuItem = { id: string; name: string; price: number | null; note: string | null; is_signature: boolean; created_by: string | null };
export type MenuPhoto = { id: string; photo_url: string; photo_thumb_url: string; created_by: string | null; created_at: string };
export type NewMenuItem = { name: string; price: number | null; note?: string; sig?: boolean };

export async function listMenu(restaurantId: string): Promise<{ items: MenuItem[]; photos: MenuPhoto[] }> {
  if (!sb) return { items: [], photos: [] };
  const [a, b] = await Promise.all([
    sb.from("menu_items").select("id,name,price,note,is_signature,created_by").eq("restaurant_id", restaurantId).order("is_signature", { ascending: false }).order("created_at"),
    sb.from("menu_photos").select("id,photo_url,photo_thumb_url,created_by,created_at").eq("restaurant_id", restaurantId).order("created_at"),
  ]);
  if (a.error) throw new Error(a.error.message);
  if (b.error) throw new Error(b.error.message);
  return { items: a.data as MenuItem[], photos: b.data as MenuPhoto[] };
}
export async function addMenuItems(restaurantId: string, items: NewMenuItem[], by: string): Promise<number> {
  if (!sb) throw new Error("데모 모드에서는 메뉴를 추가할 수 없습니다");
  const { data, error } = await sb.rpc("add_menu_items", { p_restaurant_id: restaurantId, p_items: items, p_by: by });
  if (error) throw new Error(error.message);
  return data as number;
}
export async function addMenuPhoto(restaurantId: string, url: string, thumb: string, by: string) {
  if (!sb) throw new Error("데모 모드에서는 사진을 올릴 수 없습니다");
  const { error } = await sb.rpc("add_menu_photo", { p_restaurant_id: restaurantId, p_url: url, p_thumb: thumb, p_by: by });
  if (error) throw new Error(error.message);
}
export const adminUpdateMenuItem = (id: string, m: { name: string; price: number | null; note: string | null; sig: boolean }) =>
  adminRpc("admin_update_menu_item", { p_id: id, p_name: m.name, p_price: m.price, p_note: m.note ?? "", p_sig: m.sig });
export const adminDeleteMenu = (kind: "item" | "photo", id: string) => adminRpc("admin_delete_menu", { p_kind: kind, p_id: id });

export type MenuCount = { items: number; photos: number; updated_at: string | null };
export async function menuCounts(): Promise<Map<string, MenuCount>> {
  if (!sb) return new Map();
  const { data, error } = await sb.rpc("menu_counts");
  if (error) throw new Error(error.message);
  return new Map((data as ({ restaurant_id: string } & MenuCount)[]).map((x) => [x.restaurant_id, { items: x.items, photos: x.photos, updated_at: x.updated_at }]));
}
