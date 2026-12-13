import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3210";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("404")) errors.push(m.text());
});

const results = [];
const check = (name, pass, detail = "") => results.push({ name, pass, detail });

await page.goto(`${BASE}/review`, { waitUntil: "networkidle" });

const bars = page.locator('[role="group"][aria-label="近 7 天承诺与实际"] button');
await bars.first().waitFor({ timeout: 8000 });
const labels = await bars.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label") ?? ""));
check("柱子可点击（7 天）", labels.length === 7, `${labels.length} 根`);

const withLogsIdx = labels.findIndex((l) => !/实际 0 分钟/.test(l));
const emptyIdx = labels.findIndex((l) => /实际 0 分钟/.test(l));

// 1. 默认选中带日志的一天，明细应直接可见
const defaultText = await page.locator(".card").filter({ hasText: "承诺 vs 实际" }).innerText();
check("默认展示某天明细", /实际/.test(defaultText), defaultText.split("\n").slice(-3).join(" / ").slice(0, 60));

// 2. 点空白天 → 空态文案
if (emptyIdx >= 0) {
  await bars.nth(emptyIdx).click();
  await page.waitForTimeout(300);
  const cardText = await page.locator(".card").filter({ hasText: "承诺 vs 实际" }).innerText();
  check("点空白天显示空态", /没有记日志|没有任何安排/.test(cardText), labels[emptyIdx]);
  const pressed = await bars.nth(emptyIdx).getAttribute("aria-pressed");
  check("选中状态可切换", pressed === "true");
} else {
  check("点空白天显示空态", false, "最近 7 天每天都有日志");
}

// 3. 点有日志的一天 → 出现明细行
if (withLogsIdx >= 0) {
  await bars.nth(withLogsIdx).click();
  await page.waitForTimeout(300);
  const card = page.locator(".card").filter({ hasText: "承诺 vs 实际" });
  const rows = await card.locator("ul li").count();
  const firstRow = rows > 0 ? (await card.locator("ul li").first().innerText()).replace(/\s+/g, " ") : "";
  check("点有日志的天显示明细行", rows > 0, `${rows} 行 · ${firstRow.slice(0, 40)}`);
  check("明细含时间与分钟", /\d{2}:\d{2}/.test(firstRow) && /分/.test(firstRow), firstRow.slice(0, 40));
} else {
  check("点有日志的天显示明细行", false, "最近 7 天都没有日志");
}

await page.screenshot({ path: "shots/review-drilldown.png" });

console.log("\n=== 复盘下钻验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
