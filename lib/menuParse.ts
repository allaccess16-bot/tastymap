import type { NewMenuItem } from "./data";

const NUM = String.raw`(\d{1,3}(?:[,，]\d{3})+|\d+(?:\.\d+)?)`;
const UNIT = String.raw`(만\s*원|천\s*원|원|₩|won|k)?`;
const PRICE_ONLY = new RegExp(String.raw`^₩?\s*${NUM}\s*${UNIT}\s*(~|부터)?$`, "i");
const INLINE = new RegExp(String.raw`^(.*?)[\s.:\-–—…·]*₩?\s*${NUM}\s*${UNIT}\s*(~|부터)?$`, "i");
/** 카카오맵 등에서 복사할 때 섞여 들어오는 군더더기 줄 */
const NOISE = /^(메뉴|메뉴판|메뉴 ?더보기|더보기|접기|사진|이미지|리뷰|정보 수정 제안|가격 정보.*|업데이트.*|\d{4}[.\-]\d{1,2}[.\-]\d{1,2}.*|메뉴 정보.*|\d+개의? ?메뉴.*|-|\|)$/;
const SIG = /^(대표|추천|인기|best|베스트|시그니처|signature|대표메뉴|추천메뉴|인기메뉴)$/i;
const MARKET = /^(시가|변동|가격변동|싯가|market price)$/i;
/** 카카오 메뉴의 분류 제목 (탕류, 튀김류, 사이드 및 식사류, 계절메뉴, 음료 …) — 메뉴로 저장하지 않음 */
const HEADER = /^(.{0,10}(류|메뉴)|.{0,12}\s및\s.{0,8}|음료|주류|사이드|식사|안주|세트|단품|코스|런치|디너|디저트|기타|추가|토핑|beverage|drinks?|side|dessert)$/i;
const isHeader = (s: string) => HEADER.test(s.trim());
/** 보이지 않는 문자(제로폭 공백 등) 제거 */
const clean = (s: string) => s.replace(/[\u200B-\u200D\u2060\uFEFF\u00AD]/g, "").replace(/[\u00A0\u3000]/g, " ");

function toPrice(numStr: string, unitStr = ""): number {
  let n = parseFloat(numStr.replace(/[,，]/g, ""));
  const unit = unitStr.replace(/\s/g, "").toLowerCase();
  if (unit === "만원") n *= 10000;
  else if (unit === "천원" || unit === "k") n *= 1000;
  else if (n < 100) n *= 1000; // 4.5 → 4,500 · 9 → 9,000 (천 원 단위 표기)
  return Math.round(n);
}

/**
 * 메뉴 텍스트 → 항목. 두 가지 형식을 모두 받아요.
 *  1) 한 줄에 "메뉴명 가격"  — "김치찌개 9,000원", "★제육볶음 11000", "모둠회 시가"
 *  2) 카카오맵 복사 형식     — "메뉴명 \n (대표) \n (설명) \n 13,000" 처럼 이름과 가격이 다른 줄
 */
export function parseMenuLines(text: string): NewMenuItem[] {
  const out: NewMenuItem[] = [];
  let pending: string[] = [];
  let pendingSig = false;
  const push = (name: string, price: number | null, note?: string, sig = false) => {
    name = clean(name).replace(/[\s.:\-–—…·]+$/, "").trim().slice(0, 40);
    if (!name || !/[가-힣A-Za-z0-9一-龥ぁ-んァ-ン]/.test(name) || out.some((x) => x.name === name)) return;
    out.push({ name, price, note, sig });
  };
  const flushNoPrice = () => { pending.filter((n) => !isHeader(n)).forEach((n, i) => push(n, null, undefined, pendingSig && i === 0)); pending = []; pendingSig = false; };
  /** 가격이 나왔을 때 메뉴명 고르기: 분류 제목은 건너뛰고 첫 줄 */
  const nameOf = () => pending.find((n) => !isHeader(n)) ?? null;

  for (const raw of text.split(/\r?\n/)) {
    let line = clean(raw).replace(/\s+/g, " ").trim();
    if (!line || NOISE.test(line)) continue;
    if (SIG.test(line)) { pendingSig = true; continue; }

    let sig = false;
    if (/^[★⭐*]/.test(line) || /\(대표\)|\[대표\]|\s대표$/.test(line)) {
      sig = true; line = line.replace(/^[★⭐*]\s*/, "").replace(/\(대표\)|\[대표\]|\s대표$/, "").trim();
    }

    // 가격만 있는 줄 → 바로 앞 메뉴명의 가격 (카카오 형식)
    const po = line.match(PRICE_ONLY);
    if (po || MARKET.test(line)) {
      const price = po ? toPrice(po[1], po[2]) : null;
      const nm = nameOf();
      if (nm) { push(nm, price, po ? undefined : "시가", pendingSig || sig); pending = []; pendingSig = false; }
      else if (out.length && out[out.length - 1].price == null && !out[out.length - 1].note) { out[out.length - 1].price = price; if (!po) out[out.length - 1].note = "시가"; }
      continue;
    }

    // 한 줄에 이름+가격
    const m = line.match(INLINE);
    if (m && m[1].trim()) {
      flushNoPrice();
      push(m[1], toPrice(m[2], m[3]), undefined, sig);
      continue;
    }
    const mk = line.match(/^(.*\S)\s+(시가|변동|싯가)$/);
    if (mk) { flushNoPrice(); push(mk[1], null, "시가", sig); continue; }

    // 이름 또는 설명 줄 — 가격이 나오면 첫 줄이 메뉴명, 나머지는 설명으로 버림
    if (sig) pendingSig = true;
    pending.push(line);
  }
  flushNoPrice();
  return out.slice(0, 40);
}

export const won = (n: number) => `${n.toLocaleString("ko-KR")}원`;
