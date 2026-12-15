import { chromium } from "playwright-core";
const LINK = "https://cunjin-04135.app.workbuddy.host/?sharecode=A7HMNXGGWW";
const BASE = "https://cunjin-04135.app.workbuddy.host";
const PW = process.env.CJ_PW;
const TITLE = "云端验证 联通测试";
const b = await chromium.launch({ channel: "msedge", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
const errs = [];
p.on("pageerror", (e) => errs.push("PAGEERR " + String(e).slice(0, 120)));
p.on("response", (r) => { if (r.status() >= 400 && r.url().includes("workbuddy.host")) errs.push("HTTP " + r.status() + " " + r.url().replace(BASE, "").slice(0, 60)); });

await p.goto(LINK, { waitUntil: "domcontentloaded", timeout: 60000 });
await p.waitForTimeout(2000);
console.log("1) 打开分享链接 ->", new URL(p.url()).pathname, "| 标题:", await p.title());

await p.getByLabel("密码").fill("wrong-pw");
await p.getByRole("button", { name: "进入" }).click();
await p.getByText("密码不对").waitFor({ timeout: 10000 });
console.log("2) 错误密码提示: OK");

await p.getByLabel("密码").fill(PW);
await p.getByRole("button", { name: "进入" }).click();
await p.waitForURL("**/today", { timeout: 20000 });
console.log("3) 登录成功 ->", new URL(p.url()).pathname);
await p.waitForTimeout(1500);

const quick = p.getByPlaceholder(/想到什么/);
await quick.fill(TITLE);
await p.getByRole("button", { name: "记下" }).click();
await p.getByText(`已加入任务池：${TITLE}`).waitFor({ timeout: 15000 });
console.log("4) 新建任务: OK");

await p.goto(BASE + "/tasks", { waitUntil: "networkidle" });
console.log("5) /tasks 页可见:", (await p.getByText(TITLE).count()) > 0);

const row = p.locator("li", { hasText: TITLE }).first();
await row.getByTitle("开始").click();
await p.waitForTimeout(1800);
console.log("6) 开始按钮生效:", (await p.locator("section", { hasText: "进行中" }).getByText(TITLE).count()) > 0);

console.log("7) 页面可见 cookie:", JSON.stringify((await p.evaluate(() => document.cookie)).slice(0, 30)));
const chat = await p.evaluate(async () => {
  const r = await fetch("/api/chat", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: [{ role: "user", content: "今天推进了多久" }] }) });
  return r.status;
});
console.log("8) 已登录调用 /api/chat 状态:", chat);
console.log("异常:", errs.length, errs.slice(0, 5));
await p.screenshot({ path: "C:/Users/lin/WorkBuddy/2026-12-01-11-28-05/_cloud.png" });
await b.close();
