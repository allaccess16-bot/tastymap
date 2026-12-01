"use client";
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import seed from "@/data/seed.json";
import type { NewRestaurant, NewReview, Restaurant, Review } from "./types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const sb: SupabaseClient | null = url && key ? createClient(url, key) : null;

/** Supabase 미설정 시 브라우저 localStorage 로 동작하는 데모 모드 */
export const isDemo = !sb;

const REVIEW_COLS = "id, restaurant_id, nickname, rating, comment, visit_purpose, created_at";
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
  const base = (seed.restaurants as any[]).map((r) => ({
    id: r.key, name: r.name, category: r.category, area: r.area, address: r.address ?? null,
    lat: r.lat, lng: r.lng, signature: r.signature ?? null, price_level: r.price_level ?? null,
    description: r.description ?? null, tags: r.tags ?? [], has_private_room: !!r.has_private_room,
    good_for_vip: !!r.good_for_vip, good_for_group: !!r.good_for_group,
    location_verified: !!r.location_verified, source: r.source ?? null, created_by: "seed",
    created_at: "2026-12-01T00:00:00Z",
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
  return data as Restaurant[];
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
  const { error } = await sb.rpc("add_review", {
    p_restaurant_id: r.restaurant_id, p_nickname: r.nickname, p_rating: r.rating,
    p_comment: r.comment, p_visit_purpose: r.visit_purpose ?? "", p_password: r.password,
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

export async function addRestaurant(r: NewRestaurant): Promise<string> {
  if (!sb) {
    const id = crypto.randomUUID();
    const places = lsGet<any[]>(LS_PLACES, []);
    places.push({ ...r, id, source: null, created_at: new Date().toISOString() });
    lsSet(LS_PLACES, places);
    return id;
  }
  const { data, error } = await sb.from("restaurants").insert(r).select("id").single();
  if (error) throw new Error(error.message.includes("within_10km") ? "HQ 반경 10km 밖의 위치입니다" : error.message);
  return data.id as string;
}
