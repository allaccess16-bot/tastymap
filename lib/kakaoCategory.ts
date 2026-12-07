/** 카카오 분류 → 앱 음식 종류 */
export function mapCategory(kakao: string): { category: string; sub: string } {
  const parts = kakao.split(">").map((s) => s.trim()).filter(Boolean);
  const [, main = "", ...rest] = parts; // "음식점 > 한식 > 냉면"
  const sub = rest.join(" ").replace(/,/g, "·") || main;
  const table: [RegExp, string][] = [
    [/^한식/, "한식"], [/^중식/, "중식"], [/^일식/, "일식"], [/^양식/, "양식"],
    [/아시아|베트남|태국|인도/, "아시안"], [/퓨전/, "퓨전"],
    [/분식|패스트푸드|간식|도시락|뷔페/, "분식·간편식"], [/카페|디저트|베이커리|제과/, "카페·디저트"], [/술집|호프|와인|이자카야|포장마차|바$/, "주점·바"],
  ];
  const hit = table.find(([re]) => re.test(main) || re.test(parts[0] ?? ""));
  return { category: hit?.[1] ?? (parts[0] === "카페" ? "카페·디저트" : "한식"), sub };
}
