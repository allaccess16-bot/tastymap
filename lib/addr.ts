/** "인천 서구 청라에메랄드로 79 A동" → navi: "인천 서구 청라에메랄드로 79", extra: "A동" (내비는 도로명+건물번호만 입력) */
export function splitAddress(a: string) {
  const m = a.trim().match(/^(.*?(?:로|길)\s*\d+(?:-\d+)?)(?:\s+(.*))?$/);
  return m ? { navi: m[1], extra: m[2] ?? "" } : { navi: a.trim(), extra: "" };
}
