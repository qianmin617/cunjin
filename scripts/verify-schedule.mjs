import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3210";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("404")) errors.push(m.text());
});

const results = [];
const check = (name, pass, detail = "") => results.push({ name, pass, detail });

await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });

// A：预计 16:20，空档，应原样排入
const rowA = page.locator("li").filter({ hasText: "排程测试任务A" }).first();
await rowA.waitFor({ timeout: 8000 });
const rowAText = (await rowA.innerText()).replace(/\s+/g, " ");
check("顺延池显示预计开始与用时", rowAText.includes("16:20 开始") && rowAText.includes("45 分钟"), rowAText);

await rowA.getByRole("button", { name: /排进今天/ }).click();
const blockA = page.locator("li.block-row").filter({ hasText: "排程测试任务A" }).first();
await blockA.waitFor({ timeout: 15000 });
await page.waitForTimeout(600);
const blockAText = (await blockA.innerText()).replace(/\s+/g, " ");
check(
  "按预计开始时间排入（16:20 起，45 分钟）",
  blockAText.includes("16:20") && blockAText.includes("17:05"),
  blockAText,
);

await page.reload({ waitUntil: "networkidle" });
const goneFromBacklog = await page.locator("li:not(.block-row)").filter({ hasText: "排程测试任务A" }).count();
check("排入后从顺延池消失", goneFromBacklog === 0, `count=${goneFromBacklog}`);

// B：预计 14:30，与 14:00–14:40 的固定块冲突，应顺延到 14:40
const rowB = page.locator("li:not(.block-row)").filter({ hasText: "排程测试任务B" }).first();
await rowB.getByRole("button", { name: /排进今天/ }).click();
const blockB = page.locator("li.block-row").filter({ hasText: "排程测试任务B" }).first();
await blockB.waitFor({ timeout: 15000 });
await page.waitForTimeout(600);
const blockBText = (await blockB.innerText()).replace(/\s+/g, " ");
check("撞上 14:00–14:40 的固定块后顺延到 14:40", blockBText.includes("14:40") && blockBText.includes("15:10"), blockBText);

await page.screenshot({ path: "shots/today-scheduled.png" });

// 重复排入：同一任务只应有一个块
await page.reload({ waitUntil: "networkidle" });
const dupA = await page.locator("li.block-row").filter({ hasText: "排程测试任务A" }).count();
check("同一任务不会重复排入", dupA === 1, `count=${dupA}`);

console.log("\n=== 排程验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
