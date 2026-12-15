import { chromium } from "playwright-core";
const LINK = "https://cunjin-04135.app.workbuddy.host/?sharecode=A7HMNXGGWW";
const b = await chromium.launch({ channel: "msedge", headless: true });
const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
p.on("response", async (r) => {
  if (r.url().includes("workbuddy.host") && r.status() >= 400) console.log("HTTP", r.status(), r.request().method(), r.url().slice(30, 90));
});
p.on("pageerror", (e) => console.log("PAGEERR", String(e).slice(0, 200)));
await p.goto(LINK, { waitUntil: "domcontentloaded", timeout: 60000 });
await p.waitForTimeout(1500);
await p.getByLabel("密码").fill("cunjin-nqjd65");
await p.getByRole("button", { name: "进入" }).click();
await p.waitForURL("**/today", { timeout: 20000 });
await p.waitForTimeout(3000);
console.log("url:", p.url());
console.log("title:", await p.title());
console.log("text:", (await p.evaluate(() => document.body.innerText)).replace(/\n+/g, " | ").slice(0, 400));
await p.screenshot({ path: "C:/Users/lin/WorkBuddy/2026-12-01-11-28-05/_dbg.png" });
await b.close();
