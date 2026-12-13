import { chromium } from "playwright-core";

const BASE = process.env.BASE ?? "http://localhost:3210";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const rows = [];
const add = (id, name, pass, evidence) => rows.push({ id, name, pass, evidence });

await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });

// V1 快捷键快录：按 N 应聚焦录入框
await page.keyboard.press("n");
await page.waitForTimeout(300);
const focused = await page.evaluate(() => document.activeElement?.getAttribute("placeholder") ?? "");
add("V1", "按 N 唤起快录", focused.includes("想到什么"), focused || "焦点未进入输入框");

// V2 一句话解析：界面上是否有解析入口
const bodyText = await page.locator("body").innerText();
const hasParseUi = /解析|一句话变成/.test(bodyText);
add("V2", "一句话解析成结构化字段", hasParseUi, hasParseUi ? "有解析入口" : "只有手动填写，无解析入口");

// V4 计时器
const hasTimer = /开始计时|计时中|暂停/.test(bodyText);
add("V4", "计时器（刷新可恢复）", hasTimer, hasTimer ? "有计时入口" : "无计时器，耗时靠完成时按块计算");

// V14 导出 / 导入
const hasExport = /导出|导入/.test(bodyText);
add("V14", "数据导出 / 导入", hasExport, hasExport ? "有入口" : "设置页无导出导入按钮");

await page.goto(`${BASE}/settings`, { waitUntil: "networkidle" });
// V10 AI 开关（是否有可操作的开关）
const toggle = page.getByRole("button", { name: /关闭 AI|开启 AI/ });
const switches = (await toggle.count()) + (await page.locator('[role="switch"]').count());
add("V10", "AI 可关闭（有开关）", switches > 0, switches > 0 ? `找到 ${switches} 个可操作开关` : "只显示状态，没有开关");

// V13 键盘：Tab 能到时间块
await page.goto(`${BASE}/today`, { waitUntil: "networkidle" });
await page.keyboard.press("Tab");
let reachable = false;
for (let i = 0; i < 40; i++) {
  const tag = await page.evaluate(() => document.activeElement?.className?.toString() ?? "");
  if (tag.includes("block-body")) { reachable = true; break; }
  await page.keyboard.press("Tab");
}
add("V13", "键盘可达（Tab 到时间块）", reachable, reachable ? "Tab 可聚焦时间块" : "Tab 40 次仍未到时间块");

console.log("id|name|pass|evidence");
for (const r of rows) console.log(`${r.id}|${r.name}|${r.pass ? "PASS" : "FAIL"}|${r.evidence}`);
await browser.close();
