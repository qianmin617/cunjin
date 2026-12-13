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

const stamp = Date.now().toString().slice(-4);
const withBoth = `带时间任务${stamp}`;
const onlyTitle = `只有标题任务${stamp}`;

// 1. 两个都填
await page.getByPlaceholder("想到什么？一句话写下来，回车就存").fill(withBoth);
await page.locator('input[name="startTime"]').fill("14:30");
await page.locator('input[name="estimateMin"]').fill("45");
await page.getByRole("button", { name: "记下" }).click();
await page.locator('[role="status"]').getByText(withBoth).waitFor({ timeout: 15000 });
const toast1 = await page.locator('[role="status"]').innerText();
check("两个字段都填：提示里带上时间与用时", toast1.includes("14:30 开始") && toast1.includes("45 分钟"), toast1.trim());

await page.reload({ waitUntil: "networkidle" });
const row1 = page.locator("li").filter({ hasText: withBoth }).first();
const row1Text = (await row1.innerText()).replace(/\s+/g, " ");
check("列表里显示「45 分钟 · 14:30 开始」", row1Text.includes("45 分钟") && row1Text.includes("14:30 开始"), row1Text);

// 2. 两个都留空
await page.getByPlaceholder("想到什么？一句话写下来，回车就存").fill(onlyTitle);
await page.locator('input[name="startTime"]').fill("");
await page.locator('input[name="estimateMin"]').fill("");
await page.getByRole("button", { name: "记下" }).click();
await page.locator('[role="status"]').getByText(onlyTitle).waitFor({ timeout: 15000 });
const toast2 = await page.locator('[role="status"]').innerText();
check("都留空也能建（提示里不带括号）", !toast2.includes("（"), toast2.trim());

await page.reload({ waitUntil: "networkidle" });
const row2Text = (await page.locator("li").filter({ hasText: onlyTitle }).first().innerText()).replace(/\s+/g, " ");
check("空值显示「未估时」且没有开始时间", row2Text.includes("未估时") && !row2Text.includes("开始"), row2Text);

// 3. 任务页同样口径
await page.goto(`${BASE}/tasks`, { waitUntil: "networkidle" });
const taskRow = (await page.locator("li").filter({ hasText: onlyTitle }).first().innerText()).replace(/\s+/g, " ");
check("任务页显示未估时", taskRow.includes("未估时"), taskRow);
const taskRow1 = (await page.locator("li").filter({ hasText: withBoth }).first().innerText()).replace(/\s+/g, " ");
check("任务页显示预计开始", taskRow1.includes("14:30 开始") && taskRow1.includes("45 分钟"), taskRow1);

// 4. 预计用时超范围时浏览器拦截
await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
await page.getByPlaceholder("想到什么？一句话写下来，回车就存").fill(`越界任务${stamp}`);
await page.locator('input[name="estimateMin"]').fill("9999");
const invalid = await page.locator('input[name="estimateMin"]').evaluate((el) => !el.checkValidity());
check("用时超过 600 分钟被表单拦下", invalid);

// 5. 分类与优先级仍在
check("分类输入仍可用", (await page.locator('input[name="tags"]').count()) === 1);

console.log("\n=== 表单验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
