import { chromium } from "playwright-core";
import { execFileSync } from "node:child_process";

const BASE = process.env.BASE ?? "http://localhost:3210";
const OUT = process.env.OUT ?? "./shots";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
page.on("console", (m) => {
  if (m.type() === "error" && !m.text().includes("404")) errors.push(m.text());
});

async function shot(name) {
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: false });
}

const results = [];
function check(name, pass, detail = "") {
  results.push({ name, pass, detail });
}

await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });

const titleBefore = await page.locator("h1").first().innerText();
check("今日页加载", titleBefore.length > 4, titleBefore);
await shot("01-today");

const title = `冒烟测试任务 ${Date.now().toString().slice(-4)}`;
await page.getByPlaceholder("想到什么？一句话写下来，回车就存").fill(title);
await page.getByRole("button", { name: "记下" }).click();
await page.getByText(title).first().waitFor({ timeout: 15000 });
check("新建任务", true, title);
const toast = await page.locator('[role="status"]').innerText().catch(() => "");
check("新建后有反馈文案", toast.includes(title), toast.trim());

await page.reload({ waitUntil: "networkidle" });
const inBacklog = await page.getByText(title).first().isVisible();
check("刷新后仍存在（落库）", inBacklog, title);
await shot("02-today-after-add");

await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
const taskVisible = await page.getByText(title).first().isVisible();
check("任务池可见新任务", taskVisible);
await shot("03-tasks");

const row = page.locator("li").filter({ hasText: title }).first();
await row.getByTitle("开始").click();
await page.waitForTimeout(900);
await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
const doingCount = await page.locator(".pill-doing").count();
check("状态流转到进行中", doingCount >= 3, `pill-doing=${doingCount}`);

await page.goto(`${BASE}/week`, { waitUntil: "networkidle" });
await shot("04-week");
const weekBlocks = await page.locator("[title*='–']").count();
check("周视图渲染时间块", weekBlocks >= 5, `blocks=${weekBlocks}`);

await page.goto(`${BASE}/review`, { waitUntil: "networkidle" });
await shot("05-review");
const bias = await page.getByText("估时偏差中位数").isVisible();
check("复盘页指标卡", bias);

await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
await shot("06-settings");
check("设置页", await page.getByText("服务端 API Key").isVisible());

// 完成/撤回需要在今天有块：先造一个锚点块，跑完再清掉（不碰用户数据）
execFileSync("node", ["scripts/fixture.mjs", "one"], { stdio: "ignore" });
await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
const doneBtn = page.locator('button[title^="标记完成"]').first();
const hasDoneBtn = (await doneBtn.count()) > 0;
if (hasDoneBtn) {
  await doneBtn.click();
  await page.waitForTimeout(1000);
  const undoCount = await page.locator('button[title^="撤回完成"]').count();
  check("完成后出现撤回按钮", undoCount >= 1, `undo=${undoCount}`);

  await page.reload({ waitUntil: "networkidle" });
  const undoAfterReload = await page.locator('button[title^="撤回完成"]').count();
  check("撤回按钮在刷新后仍在（状态已落库）", undoAfterReload >= 1);

  await page.locator('button[title^="撤回完成"]').first().click();
  await page.waitForTimeout(1000);
  const backToDone = await page.locator('button[title^="标记完成"]').count();
  check("撤回后回到未完成", backToDone >= 1, `doneBtn=${backToDone}`);
} else {
  check("完成后出现撤回按钮", false, "今日没有可完成的时间块");
}

await page.goto(`${BASE}/review`, { waitUntil: "networkidle" });
check("复盘页有分类归档", await page.getByText("分类归档").isVisible());
check("复盘页有 AI 问答", await page.getByText("问问你的数据").isVisible());
await page.getByRole("button", { name: "哪一类最耗时？" }).click();
await page.locator('[role="log"]').getByText(/分钟|小时|还没有按分类/).first().waitFor({ timeout: 20000 });
await page.waitForTimeout(400);
const answer = await page.locator('[role="log"]').innerText();
check(
  "AI 问答返回真实数据",
  (answer.includes("分钟") || answer.includes("小时")) && answer.includes("最耗时"),
  answer.split("\n").filter(Boolean).pop()?.slice(0, 50),
);
await shot("09-review-chat");

// dev 模式下先预热 404 路由，避免首次编译与导航竞争造成假失败
await fetch(`${BASE}/nope`).catch(() => {});

await page.goto(`${BASE}/nope`, { waitUntil: "networkidle" });
check("404 兜底", await page.getByText("这个页面不存在").isVisible());

await page.setViewportSize({ width: 390, height: 844 });
await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("移动端无横向滚动", overflow <= 0, `overflow=${overflow}`);
await shot("07-mobile-today");

await page.goto(`${BASE}/week`, { waitUntil: "networkidle" });
const weekOverflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("移动端周视图（可横向滚动容器内）", weekOverflow <= 0, `overflow=${weekOverflow}`);
await shot("08-mobile-week");

console.log("\n=== 冒烟结果 ===");
for (const r of results) {
  console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
}
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 8)) console.log(e);
}

execFileSync("node", ["scripts/fixture.mjs", "clean"], { stdio: "ignore" });
await browser.close();
const failed = results.filter((r) => !r.pass).length + errors.length;
process.exit(failed ? 1 : 0);
