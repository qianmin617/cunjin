import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3210";
const TITLE = "交互测试块";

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

const target = page.locator(".block-body").filter({ hasText: TITLE }).first();
await target.waitFor({ timeout: 8000 });
const targetText = (await target.innerText()).replace(/\s+/g, " ");
check("测试块已渲染", targetText.includes(TITLE), targetText);

// 1. 左键点击 → 编辑弹窗
await target.click();
const dialog = page.getByRole("dialog", { name: "编辑时间块" });
await dialog.waitFor({ timeout: 6000 });
check("左键点击打开编辑弹窗", (await dialog.locator('input[name="title"]').inputValue()) === TITLE);

// 2. 改标题保存
await dialog.locator('input[name="title"]').fill(`${TITLE}甲`);
await dialog.getByRole("button", { name: "保存" }).click();
await page.waitForTimeout(1300);
const renamed = await page.locator(".block-body").filter({ hasText: `${TITLE}甲` }).count();
check("编辑标题后生效", renamed > 0);

// 3. 改回
await page.locator(".block-body").filter({ hasText: `${TITLE}甲` }).first().click();
await page.getByRole("dialog", { name: "编辑时间块" }).locator('input[name="title"]').fill(TITLE);
await page.getByRole("dialog", { name: "编辑时间块" }).getByRole("button", { name: "保存" }).click();
await page.waitForTimeout(1200);
check("标题可改回", (await page.locator(".block-body").filter({ hasText: TITLE }).count()) > 0);

// 4. 右键菜单
await page.locator(".block-body").filter({ hasText: TITLE }).first().click({ button: "right" });
const menu = page.getByRole("menu", { name: "时间块操作" });
await menu.waitFor({ timeout: 4000 });
const itemCount = await menu.getByRole("menuitem").count();
check("右键弹出菜单", itemCount >= 3, `${itemCount} 项`);
await page.screenshot({ path: "shots/today-contextmenu.png" });

await menu.getByRole("menuitem", { name: /编辑/ }).click();
const reopened = await page.getByRole("dialog", { name: "编辑时间块" }).isVisible();
check("菜单里的「编辑」打开弹窗", reopened);
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// 5. 键盘可达（趁测试块还在）
await page.locator(".block-body").first().focus();
await page.keyboard.press("Enter");
check("键盘 Enter 打开编辑", await page.getByRole("dialog", { name: "编辑时间块" }).isVisible());
await page.keyboard.press("Escape");
await page.waitForTimeout(300);

// 6. 超过 8 小时 → 温和提醒（测试块 9 小时，必然超）
await page.reload({ waitUntil: "networkidle" });
const notice = page.locator(".soft-note");
const noticeVisible = await notice.isVisible();
const noticeText = noticeVisible ? (await notice.innerText()).replace(/\s+/g, " ") : "";
check("计划超 8 小时出现提醒", noticeVisible && noticeText.includes("8 小时"), noticeText.slice(0, 50));
await page.screenshot({ path: "shots/today-softlimit.png" });

// 6. 顺延按钮：应删掉最低优先级的那一块（测试块 priority 3）
const before = await page.locator(".block-body").count();
await notice.getByRole("button", { name: /顺延最低优先级/ }).click();
await page.waitForTimeout(1600);
const after = await page.locator(".block-body").count();
const testBlockLeft = await page.locator(".block-body").filter({ hasText: TITLE }).count();
check("顺延减掉一块且移除最低优先级", after === before - 1 && testBlockLeft === 0, `${before} → ${after}`);


// 8. 移动端无溢出
await page.setViewportSize({ width: 390, height: 844 });
await page.reload({ waitUntil: "networkidle" });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check("移动端无横向溢出", overflow <= 0, `overflow=${overflow}`);

console.log("\n=== 交互验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
