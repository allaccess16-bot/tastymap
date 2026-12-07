// 하나금융그룹 청라 헤드쿼터 — 인천 서해구 에코로 132 (카카오 주소 검색 좌표, 2026-12-07 확인)
export const HQ = {
  name: "하나금융그룹 청라 HQ",
  address: "인천 서해구 에코로 132",
  lat: Number(process.env.NEXT_PUBLIC_HQ_LAT ?? 37.55315),
  lng: Number(process.env.NEXT_PUBLIC_HQ_LNG ?? 126.62571),
};

export const RADIUS_KM = 10;
export const MAX_RATING = 7;
export const MAKER = "제작자 : 하나금융그룹 김용천 과장";

export type AreaKey = "hq" | "lake" | "canal" | "costco" | "jsj" | "east" | "geomam" | "ruwon" | "etc";

/** 가이드맵 '존' — 지도 위 색 영역 + 간판으로 표시 */
export const AREAS: Record<AreaKey, { label: string; emoji: string; lat: number; lng: number; r: number; color: string }> = {
  hq: { label: "HQ 스테이션", emoji: "🏢", lat: 37.55315, lng: 126.62571, r: 650, color: "#2fb59a" },
  costco: { label: "코스트코 마켓", emoji: "🛒", lat: 37.5396, lng: 126.6175, r: 550, color: "#5aa9e6" },
  jsj: { label: "정서진·아라뱃길", emoji: "🌅", lat: 37.5615, lng: 126.6105, r: 950, color: "#ff8c69" },
  lake: { label: "호수공원 레이크", emoji: "🦢", lat: 37.5300, lng: 126.6355, r: 800, color: "#4cc3d9" },
  canal: { label: "커낼웨이 스트리트", emoji: "⛵", lat: 37.5312, lng: 126.6490, r: 1050, color: "#ffb347" },
  east: { label: "청라 이스트", emoji: "🌳", lat: 37.5372, lng: 126.6575, r: 550, color: "#8ccf6d" },
  geomam: { label: "검암·아라뱃길", emoji: "🚉", lat: 37.5700, lng: 126.6790, r: 900, color: "#b98be8" },
  ruwon: { label: "루원시티", emoji: "🏙️", lat: 37.5275, lng: 126.6720, r: 600, color: "#f78fb3" },
  etc: { label: "기타", emoji: "📍", lat: 37.55315, lng: 126.62571, r: 0, color: "#a0a8b5" },
};

export const LANDMARKS = [
  { name: "코스트코", lat: 37.53968, lng: 126.61751, emoji: "🛒" },
  { name: "정서진", lat: 37.557, lng: 126.6047, emoji: "🌅" },
  { name: "청라호수공원", lat: 37.53265, lng: 126.6343, emoji: "🦢" },
];

export const CATEGORIES = ["한식", "중식", "일식", "양식", "아시안", "퓨전", "분식·간편식", "카페·디저트", "주점·바"] as const;

export const CATEGORY_META: Record<string, { emoji: string; color: string; hint: string }> = {
  한식: { emoji: "🍚", color: "#ff7b54", hint: "구이·탕·전골·백반" },
  중식: { emoji: "🥟", color: "#ffb100", hint: "짜장·짬뽕·마라" },
  일식: { emoji: "🍣", color: "#4d96ff", hint: "초밥·참치·라멘" },
  양식: { emoji: "🍝", color: "#9b72e8", hint: "파스타·스테이크" },
  아시안: { emoji: "🍜", color: "#2ec4b6", hint: "쌀국수·태국·인도" },
  퓨전: { emoji: "🌮", color: "#ff6fa5", hint: "퓨전·다국적" },
  "분식·간편식": { emoji: "🍔", color: "#7bc950", hint: "분식·버거·푸드코트" },
  "카페·디저트": { emoji: "🧁", color: "#e88fb4", hint: "카페·베이커리" },
  "주점·바": { emoji: "🍺", color: "#8a7f73", hint: "이자카야·호프·와인바" },
};
export const catMeta = (c: string) => CATEGORY_META[c] ?? { emoji: "🍴", color: "#a0a8b5", hint: "" };

/** 1인 기준 금액대 */
export const PRICES = [
  { level: 1, label: "₩", range: "~1만원", name: "가성비" },
  { level: 2, label: "₩₩", range: "1~2만원", name: "보통" },
  { level: 3, label: "₩₩₩", range: "2~4만원", name: "든든" },
  { level: 4, label: "₩₩₩₩", range: "4~7만원", name: "고급" },
  { level: 5, label: "₩₩₩₩₩", range: "7만원~", name: "프리미엄" },
] as const;
export const priceOf = (lv?: number | null) => PRICES.find((p) => p.level === lv);

export const PURPOSES = ["점심", "회식", "접대/VIP", "감사대응", "가족/개인"] as const;
