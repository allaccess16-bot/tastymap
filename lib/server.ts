import "server-only";
import { createClient } from "@supabase/supabase-js";
import seed from "@/data/seed.json";

export type PlaceCard = {
  id: string; name: string; category: string; subcategory: string | null; address: string | null;
  price_level: number | null; drive_min: number | null; avg_rating: number; review_count: number; kakao_rating: number | null; photo_url: string | null;
};

/** 공유 미리보기용 가게 요약 (Supabase, 미설정 시 시드) */
export async function getPlaceCard(id: string): Promise<PlaceCard | null> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (url && key) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
    const sb = createClient(url, key, { auth: { persistSession: false } });
    const { data } = await sb.from("restaurant_stats")
      .select("id, name, category, subcategory, address, price_level, drive_min, avg_rating, review_count, kakao_rating, photo_url")
      .eq("id", id).maybeSingle();
    const card = (data as PlaceCard) ?? null;
    if (card && card.kakao_rating != null && Number(card.kakao_rating) <= 0) card.kakao_rating = null;
    return card;
  }
  const r: any = (seed.restaurants as any[]).find((x) => x.key === id);
  return r ? { id: r.key, name: r.name, category: r.category, subcategory: r.subcategory ?? null, address: r.address ?? null,
    price_level: r.price_level ?? null, drive_min: null, avg_rating: 0, review_count: 0, kakao_rating: null, photo_url: null } : null;
}
