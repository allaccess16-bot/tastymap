// data/seed.json -> supabase/seed.sql
// 좌표가 없는 항목은 권역 중심 + 결정적 오프셋(최대 ~300m)으로 대략 배치하고 location_verified=false 로 둡니다.
import fs from "node:fs";

const AREAS = {
  hq: [37.5547, 126.6268], costco: [37.5396, 126.6175], jsj: [37.5615, 126.6105],
  lake: [37.5300, 126.6355], canal: [37.5312, 126.6490], east: [37.5372, 126.6575],
  geomam: [37.5700, 126.6790], ruwon: [37.5275, 126.6720], etc: [37.5547, 126.6268],
};
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

const seedPath = new URL("../data/seed.json", import.meta.url);
const seed = JSON.parse(fs.readFileSync(seedPath, "utf8"));
for (const r of seed.restaurants) {
  if (r.lat == null) {
    const [la, ln] = AREAS[r.area];
    const h = hash(r.key);
    const ang = ((h % 360) * Math.PI) / 180;
    const dist = 0.0012 + ((h >> 9) % 100) / 100 * 0.0015;
    r.lat = +(la + Math.sin(ang) * dist).toFixed(5);
    r.lng = +(ln + Math.cos(ang) * dist * 1.26).toFixed(5);
    r.location_verified = false;
  }
  r.location_verified ??= false;
}
fs.writeFileSync(seedPath, JSON.stringify(seed, null, 2) + "\n");

const q = (v) => (v == null ? "null" : `'${String(v).replace(/'/g, "''")}'`);
const arr = (a) => `array[${(a || []).map(q).join(",")}]::text[]`;
const COLS = ["name","category","subcategory","area","address","address_detail","jibun_address","address_note","lat","lng",
  "signature","price_level","meal_times","hours","phone","parking","description","tags",
  "has_private_room","good_for_vip","good_for_group","location_verified","source"];
const val = (r, c) => {
  const v = r[c];
  if (c === "tags" || c === "meal_times") return arr(v ?? (c === "meal_times" ? ["lunch", "dinner"] : []));
  if (["has_private_room","good_for_vip","good_for_group","location_verified"].includes(c)) return String(!!v);
  if (["lat","lng","price_level"].includes(c)) return v ?? "null";
  return q(v);
};
const rows = seed.restaurants.map((r) => `  (${COLS.map((c) => val(r, c)).join(", ")}, 'seed')`);
const sql = `-- 자동 생성: node scripts/gen-seed.mjs (data/seed.json 기준)
-- schema.sql 실행 후 SQL Editor에서 실행하세요. 중복 실행 시 같은 이름은 건너뜁니다.
insert into public.restaurants (${COLS.join(", ")}, created_by)
select * from (values
${rows.join(",\n")}
) v(${COLS.join(", ")}, created_by)
where not exists (select 1 from public.restaurants r where r.name = v.name);
`;
fs.writeFileSync(new URL("../supabase/seed.sql", import.meta.url), sql);
console.log(`seed.sql: ${seed.restaurants.length} restaurants`);
