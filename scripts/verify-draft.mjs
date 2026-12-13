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

const blocksBefore = await page.locator(".block-body").count();

// 1. 生成草案
await page.getByRole("button", { name: /AI 排今天/ }).click();
const dialog = page.getByRole("dialog", { name: "AI 排程草案" });
await dialog.waitFor({ timeout: 20000 });
await dialog.locator("ul li").first().waitFor({ timeout: 20000 });

const rows = dialog.locator("ul li");
const rowCount = await rows.count();
check("草案生成出条目", rowCount > 0, `${rowCount} 条`);

const dialogText = await dialog.innerText();
check("草案带取舍说明", /按截止与优先级|合计/.test(dialogText), (dialogText.match(/按截止与优先级[^\n]*/) ?? [""])[0].slice(0, 44));
check("草案里包含测试任务", dialogText.includes("草案测试"), "含 草案测试A/B/C");

const blocksWhileDraft = await page.locator(".block-body").count();
check("确认前不写库", blocksWhileDraft === blocksBefore, `${blocksBefore} → ${blocksWhileDraft}`);

// 2. 只留测试任务，其余逐条移除
for (let i = 0; i < 40; i++) {
  const count = await rows.count();
  let removed = false;
  for (let j = 0; j < count; j++) {
    const txt = await rows.nth(j).innerText();
    if (!txt.includes("草案测试")) {
      await rows.nth(j).getByRole("button").click();
      removed = true;
      break;
    }
  }
  if (!removed) break;
}
const left = await rows.count();
check("可以逐条删掉不要的", left === 3, `剩 ${left} 条`);

// 3. 确认排入
await dialog.getByRole("button", { name: /确认排入/ }).click();
await dialog.waitFor({ state: "detached", timeout: 20000 });
await page.waitForTimeout(800);

const blockTitles = await page.locator(".block-body").allInnerTexts();
const draftBlocks = blockTitles.filter((t) => t.includes("草案测试")).length;
check("确认后只排入留下的 3 件", draftBlocks === 3, `blocks=${draftBlocks}`);

// 4. 刷新后仍在（真的落库）
await page.reload({ waitUntil: "networkidle" });
const afterReload = (await page.locator(".block-body").allInnerTexts()).filter((t) => t.includes("草案测试")).length;
check("刷新后仍在", afterReload === 3, `blocks=${afterReload}`);

await page.screenshot({ path: "shots/today-draft.png" });

console.log("\n=== AI 草案验证 ===");
for (const r of results) console.log(`${r.pass ? "PASS" : "FAIL"}  ${r.name}${r.detail ? "  · " + r.detail : ""}`);
if (errors.length) {
  console.log("\n=== 页面报错 ===");
  for (const e of [...new Set(errors)].slice(0, 6)) console.log(e);
}
await browser.close();
process.exit(results.some((r) => !r.pass) || errors.length ? 1 : 0);
