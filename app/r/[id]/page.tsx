import type { Metadata } from "next";
import { getPlaceCard } from "@/lib/server";
import { priceOf } from "@/lib/config";
import { splitAddress } from "@/lib/addr";
import Go from "./Go";

export const revalidate = 600;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const r = await getPlaceCard(id);
  if (!r) return { title: "청라 맛집 가이드맵" };
  const bits = [
    [r.category, r.subcategory].filter(Boolean).join(" · "),
    r.review_count ? `동료 평점 ${r.avg_rating.toFixed(1)}/7 (${r.review_count})` : null,
    r.drive_min != null ? `점심 차로 ${r.drive_min}분` : null,
    priceOf(r.price_level) ? `1인 ${priceOf(r.price_level)!.range}` : null,
    r.address ? splitAddress(r.address).navi : null,
  ].filter(Boolean).join(" · ");
  const title = `${r.name} — 청라 맛집 가이드맵`;
  return { title, description: bits, openGraph: { title, description: bits, type: "website" }, twitter: { card: "summary_large_image", title, description: bits } };
}

export default async function SharedPlace({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ from?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const r = await getPlaceCard(id);
  const target = r ? `/?r=${encodeURIComponent(r.id)}${sp.from ? `&from=${encodeURIComponent(sp.from)}` : ""}` : "/";
  return <Go to={target} name={r?.name} />;
}
