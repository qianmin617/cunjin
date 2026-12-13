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

const rowA = () => page.locator("li.block-row").filter({ hasText: "拖动测试A" }).first();
const timeOf = async (row) => {
  const text = (await row.innerText()).replace(/\s+/g, " ");
  const m = text.match(/(\d{2}:\d{2}) (\d{2}:\d{2})/);
  return m ? `${m[1]}-${m[2]}` : text.slice(0, 30);
};

await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
await rowA().waitFor({ timeout: 8000 });
check("测试块初始时间", (await timeOf(rowA())) === "16:00-16:45", await timeOf(rowA()));

// 1. 向上拖 30px（=30 分钟）→ 09:30
const grip = rowA().getByRole("button", { name: /拖动调整/ });
const box = await grip.boundingBox();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
await page.mouse.down();
await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - 30, { steps: 10 });
await page.mouse.up();
await page.getByText(/已移到 15:30/).waitFor({ timeout: 15000 });
await rowA().getByText("15:30").waitFor({ timeout: 10000 });
check("向上拖 30 分钟生效", (await timeOf(rowA())) === "15:30-16:15", await timeOf(rowA()));

// 2. 向下拖 60px → 10:30 会撞上 11:00 的块，应被拒绝且位置不变
const grip2 = rowA().getByRole("button", { name: /拖动调整/ });
const box2 = await grip2.boundingBox();
await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2);
await page.mouse.down();
await page.mouse.move(box2.x + box2.width / 2, box2.y + box2.height / 2 + 60, { steps: 10 });
await page.mouse.up();
await page.getByText(/占着，没动/).waitFor({ timeout: 15000 });
check("拖到冲突位置被拒绝", (await timeOf(rowA())) === "15:30-16:15", await timeOf(rowA()));

// 3. 键盘微调 +15 分钟
await rowA().getByRole("button", { name: /拖动调整/ }).focus();
await page.keyboard.press("ArrowDown");
await page.getByText(/已移到 15:45/).waitFor({ timeout: 15000 });
await rowA().getByText("15:45").waitFor({ timeout: 10000 });
check("方向键 +15 分钟", (await timeOf(rowA())) === "15:45-16:30", await timeOf(rowA()));

// 4. 刷新后仍是新时间（真落库）
await page.reload({ waitUntil: "networkidle" });
check("刷新后时间保留", (await timeOf(rowA())) === "15:45-16:30", await timeOf(rowA()));

await page.screenshot({ path: "shots/today-drag.png" });

console.log("\n=== 拖拽验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
