// 하나금융그룹 청라 그룹 헤드쿼터 (청라국제도시역 인근). 정확한 좌표로 바꾸려면 환경변수로 덮어쓰세요.
export const HQ = {
  name: "하나금융그룹 청라 HQ",
  lat: Number(process.env.NEXT_PUBLIC_HQ_LAT ?? 37.5547),
  lng: Number(process.env.NEXT_PUBLIC_HQ_LNG ?? 126.6268),
};

export const RADIUS_KM = 10;

export type AreaKey = "hq" | "lake" | "canal" | "costco" | "jsj" | "east" | "geomam" | "ruwon" | "etc";

export const AREAS: Record<AreaKey, { label: string; lat: number; lng: number }> = {
  hq: { label: "HQ·청라국제도시역", lat: 37.5552, lng: 126.6254 },
  costco: { label: "코스트코·스타필드", lat: 37.5396, lng: 126.6175 },
  jsj: { label: "정서진·아라뱃길", lat: 37.557, lng: 126.6047 },
  lake: { label: "청라호수공원·CGV", lat: 37.5322, lng: 126.6385 },
  canal: { label: "커낼웨이", lat: 37.5294, lng: 126.6436 },
  east: { label: "청라 동측(심곡천)", lat: 37.5395, lng: 126.6575 },
  geomam: { label: "검암·경서", lat: 37.5692, lng: 126.6736 },
  ruwon: { label: "루원시티·가정", lat: 37.526, lng: 126.6752 },
  etc: { label: "기타 (반경 10km)", lat: 37.5547, lng: 126.6268 },
};

// 지도에 표시할 랜드마크 (OSM 좌표)
export const LANDMARKS = [
  { name: "코스트코 청라점", lat: 37.53968, lng: 126.61751 },
  { name: "정서진", lat: 37.557, lng: 126.6047 },
  { name: "청라호수공원", lat: 37.53265, lng: 126.6343 },
];

export const CATEGORIES = ["한식", "고기/구이", "중식", "일식", "양식", "해산물", "분식/간편식", "카페/디저트", "주점", "기타"] as const;

export const PURPOSES = ["점심", "회식", "접대/VIP", "감사대응", "가족/개인"] as const;

export const PRICE_LABEL = ["", "₩ (~1.5만)", "₩₩ (1.5~3만)", "₩₩₩ (3~6만)", "₩₩₩₩ (6만~)"];

export const CATEGORY_COLOR: Record<string, string> = {
  한식: "#f08c5a",
  "고기/구이": "#e8737a",
  중식: "#f2a93b",
  일식: "#5b9bd5",
  양식: "#9b87e0",
  해산물: "#3fb4b0",
  "분식/간편식": "#8cc152",
  "카페/디저트": "#e584b0",
  주점: "#8a94a6",
  기타: "#a0a8b5",
};

export const CATEGORY_EMOJI: Record<string, string> = {
  한식: "🍚",
  "고기/구이": "🥩",
  중식: "🥟",
  일식: "🍣",
  양식: "🍝",
  해산물: "🦐",
  "분식/간편식": "🍔",
  "카페/디저트": "☕",
  주점: "🍺",
  기타: "🍴",
};

export const MAKER = "제작자 : 하나금융그룹 김용천 과장";
