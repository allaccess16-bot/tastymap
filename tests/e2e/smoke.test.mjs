// 주요 기능 회귀 테스트 (읽기 전용 — 리뷰·메뉴 작성 등 쓰기 동작은 하지 않음)
// 실행: E2E_URL=http://localhost:3100 node --test tests/e2e/
// Playwright는 navigator.webdriver=true 라서 방문 통계(track)도 기록되지 않습니다.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
// 설치된 Playwright 사용 (프로젝트 의존성에 넣지 않음 — CI 에서는 npx playwright 설치 후 NODE_PATH 지정)
const { chromium, devices } = createRequire(import.meta.url)("playwright");

const BASE = (process.env.E2E_URL ?? "http://localhost:3100").replace(/\/$/, "");
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser?.close(); });

/** 콘솔 오류를 모으는 새 페이지 */
async function open(path = "/", opts = {}) {
  const ctx = await browser.newContext({ locale: "ko-KR", timezoneId: "Asia/Seoul", ...opts });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" && !/favicon|tile\.openstreetmap|Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await page.goto(BASE + path, { waitUntil: "domcontentloaded" });
  return { page, ctx, errors };
}
const listReady = (page) => page.waitForFunction(() => document.querySelectorAll("ul.list > li > button.card").length > 10, null, { timeout: 30000 });

test("메인: 목록·지도·셔틀 카드가 뜨고 콘솔 오류가 없다", async () => {
  const { page, ctx, errors } = await open("/");
  await listReady(page);
  const n = await page.locator("ul.list > li > button.card").count();
  assert.ok(n >= 50, `가게 수 ${n}`);
  assert.ok(await page.locator(".leaflet-marker-icon").count() > 10, "지도 핀");
  assert.ok(await page.locator(".shuttle-card").isVisible(), "셔틀 카드");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("상세: 가게를 누르면 상세가 열리고 '목록'으로 돌아온다", async () => {
  const { page, ctx, errors } = await open("/");
  await listReady(page);
  const first = page.locator("ul.list > li > button.card").first();
  const name = (await first.locator("strong").textContent()).trim();
  await first.click();
  await page.waitForSelector(`h2:text-is("${name}")`, { timeout: 15000 });
  await page.waitForSelector("section.menu", { timeout: 15000 });
  await page.click("button.back");
  await listReady(page);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("상세 전환: 빠르게 다른 가게로 바꿔도 리뷰 목록이 섞이지 않는다", async () => {
  const { page, ctx } = await open("/");
  await listReady(page);
  // 리뷰가 있는 가게 2곳을 고름
  const cards = page.locator("ul.list > li > button.card:has(.li-reviews)");
  if (await cards.count() < 2) { await ctx.close(); return; }
  const a = (await cards.nth(0).locator("strong").textContent()).trim();
  const b = (await cards.nth(1).locator("strong").textContent()).trim();
  // 네트워크를 느리게 해서 첫 가게의 리뷰 응답이 늦게 도착하게 만듦
  let delay = true;
  await page.route("**/rest/v1/reviews*", async (route) => { if (delay) { delay = false; await new Promise((r) => setTimeout(r, 2500)); } await route.continue(); });
  await cards.nth(0).click();
  await page.waitForSelector(`h2:text-is("${a}")`);
  await page.click("button.back");
  await listReady(page);
  await page.locator(`ul.list > li > button.card:has(strong:text-is("${b}"))`).click();
  await page.waitForSelector(`h2:text-is("${b}")`);
  await page.waitForTimeout(3500); // 늦게 온 첫 가게 응답이 반영될 시간
  const shownFor = await page.evaluate(() => document.querySelector(".reviews")?.getAttribute("data-restaurant") ?? null);
  const heading = await page.locator(".detail h2").first().textContent();
  assert.equal(heading.trim(), b);
  if (shownFor !== null) assert.equal(shownFor, await page.evaluate(() => new URL(location.href).searchParams.get("r")), "리뷰 목록이 현재 가게 것이어야 함");
  await ctx.close();
});

test("추천: 뽑기 도중 조건을 바꾸면 이전 조건의 결과가 나오지 않는다", async () => {
  const { page, ctx, errors } = await open("/");
  await listReady(page);
  await page.click("button.rec-cta");
  await page.waitForSelector(".modal.recommend");
  await page.click(".modal.recommend .seg2 button:nth-child(1)"); // 점심
  await page.click(".rec-actions .btn.accent");                   // 뽑기 시작
  await page.waitForTimeout(150);
  await page.click(".modal.recommend .seg2 button:nth-child(2)"); // 도중에 저녁으로 변경
  await page.waitForTimeout(2500);                                 // 이전 회차가 끝났을 시간
  assert.equal(await page.locator(".slot.done").count(), 0, "조건을 바꾼 뒤 결과가 저절로 나오면 안 됨");
  assert.equal(await page.locator(".rec-actions .btn.accent").textContent().then((t) => t.includes("두구두구")), false, "뽑기 상태가 풀려야 함");
  // 새 조건으로 다시 뽑으면 정상 동작
  await page.click(".rec-actions .btn.accent");
  await page.waitForSelector(".slot.done", { timeout: 5000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("구역: 구역 이름을 누르면 그 구역 가게만 보인다", async () => {
  const { page, ctx } = await open("/");
  await listReady(page);
  const before = await page.locator("ul.list > li > button.card").count();
  await page.locator(".zone-sign").first().click();
  await page.waitForSelector(".area-banner");
  const afterN = await page.locator("ul.list > li > button.card").count();
  assert.ok(afterN < before, `${before} → ${afterN}`);
  await ctx.close();
});

test("모바일: 상세에서 휴대폰 뒤로가기를 누르면 사이트를 떠나지 않고 목록으로 돌아온다", async () => {
  const { page, ctx } = await open("/", { ...devices["iPhone 13"] });
  await listReady(page);
  await page.locator("ul.list > li > button.card").first().click();
  await page.waitForSelector("button.back");
  await page.goBack();
  await listReady(page);
  assert.ok(page.url().startsWith(BASE));
  await ctx.close();
});

test("공유 링크 /r/{id}: 미리보기 메타가 있고 지도 상세로 이동한다", async () => {
  const { page, ctx } = await open("/");
  await listReady(page);
  await page.locator("ul.list > li > button.card").first().click();
  await page.waitForFunction(() => new URL(location.href).searchParams.get("r"));
  const id = await page.evaluate(() => new URL(location.href).searchParams.get("r"));
  const res = await fetch(`${BASE}/r/${id}`);
  const html = await res.text();
  assert.match(html, /property="og:title"/);
  assert.match(html, /og:image/);
  const p2 = await ctx.newPage();
  await p2.goto(`${BASE}/r/${id}`);
  await p2.waitForURL((u) => u.searchParams.get("r") === id, { timeout: 15000 });
  await ctx.close();
});

test("포스터: QR 코드가 그려진다", async () => {
  const { page, ctx, errors } = await open("/poster");
  await page.waitForSelector(".lx-qr-code svg", { timeout: 20000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("보안 헤더: 클릭재킹 방지·Referrer-Policy·nosniff", async () => {
  const res = await fetch(BASE + "/");
  assert.equal(res.headers.get("x-frame-options"), "DENY");
  assert.ok(res.headers.get("referrer-policy"));
  assert.equal(res.headers.get("x-content-type-options"), "nosniff");
  assert.ok(res.headers.get("content-security-policy") || res.headers.get("content-security-policy-report-only"));
});
