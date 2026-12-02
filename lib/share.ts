import { MAX_RATING, priceOf } from "./config";
import { splitAddress } from "./addr";
import { appLink, placeLink } from "./site";
import type { Restaurant } from "./types";

export type ShareTarget = { kind: "app" } | { kind: "place"; r: Restaurant; intro?: string };

export function shareUrl(t: ShareTarget, from: string) {
  return t.kind === "app" ? appLink(from) : placeLink(t.r.id, from);
}

export function shareMessage(t: ShareTarget) {
  if (t.kind === "app") {
    return [
      "🍽 청라 HQ 근처 맛집 지도 공유해요!",
      "동료들 별점·리뷰, 점심 차량 시간, 내비용 주소가 다 있고",
      "‘오늘 뭐 먹지?’ 뽑기로 점심 메뉴도 골라줘요 🎰",
      "다녀온 곳에 리뷰 하나씩 남겨주세요 🙏",
    ].join("\n");
  }
  const r = t.r;
  const p = priceOf(r.price_level);
  const lines = [
    t.intro ?? "🍽 여기 어때요?",
    `【${r.name}】 ${[r.category, r.subcategory].filter(Boolean).join(" · ")}`,
    [
      r.review_count ? `⭐ 동료 평점 ${r.avg_rating.toFixed(1)}/${MAX_RATING} (${r.review_count})` : null,
      r.kakao_rating != null ? `카카오 ${Number(r.kakao_rating).toFixed(1)}/5` : null,
      r.drive_min != null ? `🚗 점심 차로 ${r.drive_min}분` : null,
      p ? `💰 1인 ${p.range}` : null,
    ].filter(Boolean).join(" · "),
    r.address ? `📍 ${splitAddress(r.address).navi}` : null,
  ];
  return lines.filter(Boolean).join("\n");
}

export async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text;
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand("copy");
    ta.remove();
    return ok;
  }
}
