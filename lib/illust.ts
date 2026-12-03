/** 사진이 없을 때 쓰는 음식 일러스트 (Microsoft Fluent Emoji 3D, MIT 라이선스) — 세부 종류·상호 키워드로 자동 선택 */
const RULES: [RegExp, string][] = [
  [/냉면|막국수|국수|칼국수|라멘|쌀국수|베트남|짬뽕|우동/, "steaming_bowl"],
  [/만두/, "dumpling"],
  [/초밥|스시|오마카세|참치|숙성회|회$|횟집/, "sushi"],
  [/바닷가재|랍스터/, "lobster"],
  [/대하|새우|해산물|해물|아구|낙지/, "fried_shrimp"],
  [/장어|생선/, "fish"],
  [/국밥|순대|해장|곰탕|설렁탕|갈비탕|해신탕|추어탕|탕|전골|찌개|샤브/, "pot_of_food"],
  [/갈비|오리/, "meat_on_bone"],
  [/구이|한우|소고기|삼겹|곱창|막창|흑돼지|연탄|정육|야키니쿠|고기/, "cut_of_meat"],
  [/뷔페|한정식|정식|백반/, "bento_box"],
  [/순두부|청국장/, "shallow_pan_of_food"],
  [/피자/, "pizza"],
  [/파스타|이탈리안|비스트로|스파게티/, "spaghetti"],
  [/브런치/, "pancakes"],
  [/멕시칸|타코|브라질/, "taco"],
  [/태국|카레|인도/, "curry_rice"],
  [/마라|짜장|코스요리/, "takeout_box"],
  [/와인/, "wine_glass"],
  [/이자카야|사케/, "sake"],
  [/커피/, "hot_beverage"],
  [/베이커리|빵/, "croissant"],
  [/버거|푸드코트/, "hamburger"],
];
const BY_CATEGORY: Record<string, string> = {
  한식: "cooked_rice", 중식: "dumpling", 일식: "sushi", 양식: "spaghetti", 아시안: "curry_rice", 퓨전: "taco",
  "분식·간편식": "hamburger", "카페·디저트": "shortcake", "주점·바": "beer_mug",
};

export function illustOf(r: { name: string; category: string; subcategory?: string | null }) {
  const text = `${r.subcategory ?? ""} ${r.name}`;
  const key = RULES.find(([re]) => re.test(text))?.[1] ?? BY_CATEGORY[r.category] ?? "fork_and_knife_with_plate";
  return `/illust/${key}.png`;
}
