/** 배포 주소 (서버: Vercel 프로덕션 도메인, 클라이언트: 현재 origin) */
export function siteUrl() {
  if (typeof window !== "undefined") return window.location.origin;
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "https://tastymap.vercel.app";
}

/** 공유용 링크 — /r/{id} 는 미리보기 카드(OG)를 가진 뒤 지도 상세로 이동 */
export const placeLink = (id: string, from?: string) => `${siteUrl()}/r/${encodeURIComponent(id)}${from ? `?from=${from}` : ""}`;
export const appLink = (from?: string) => `${siteUrl()}/${from ? `?from=${from}` : ""}`;
